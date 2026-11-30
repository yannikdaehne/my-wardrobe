import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { generateProductPhoto, planProductPhoto } from "@/lib/ai/product-photo";
import { type CategoryNode, categoryLabel } from "@/lib/db/categories";
import { WARDROBE_BUCKET } from "@/lib/db/images";
import { slotLookup } from "@/lib/db/outfits";
import { commitStaged, stageImage } from "./staging";

export type UnifyStatus = "existing" | "generated" | "already" | "skipped";
export type UnifyResult = { itemId: string; name: string; status: UnifyStatus; message?: string };

const MAX_SOURCES = 6;

/**
 * Sorgt bei einem vorhandenen Teil für ein einheitliches Hauptbild (einzeln, auf Weiß):
 * passendes vorhandenes Bild wird Hauptbild, sonst wird eines per KI erzeugt und vorangestellt.
 * Bereits vereinheitlichte Teile werden übersprungen (keine doppelten Kosten).
 */
export async function unifyItemPhoto(supabase: SupabaseClient, userId: string, itemId: string, tree: CategoryNode[], force = false): Promise<UnifyResult> {
  const { data: item } = await supabase
    .from("clothing_items")
    .select("id, name, category_id, subcategory_id, primary_color, color_shade, ai_metadata, clothing_images(id, storage_path, is_primary, sort_order, derived_from)")
    .eq("id", itemId)
    .maybeSingle();
  if (!item) return { itemId, name: "?", status: "skipped", message: "Nicht gefunden." };
  const meta = (item.ai_metadata as Record<string, unknown> | null) ?? {};
  if (!force && (meta.productPhoto as { status?: string } | undefined)?.status === "ok") return { itemId, name: item.name, status: "already" };

  const roots = ((item.clothing_images ?? []) as { id: string; storage_path: string; is_primary: boolean; sort_order: number; derived_from: string | null }[])
    .filter((i) => !i.derived_from)
    .sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order)
    .slice(0, MAX_SOURCES);
  if (!roots.length) return { itemId, name: item.name, status: "skipped", message: "Kein Bild vorhanden." };

  const buffers: Buffer[] = [];
  const usable: typeof roots = [];
  for (const r of roots) {
    const { data } = await supabase.storage.from(WARDROBE_BUCKET).download(r.storage_path);
    if (data) {
      buffers.push(Buffer.from(await data.arrayBuffer()));
      usable.push(r);
    }
  }
  if (!buffers.length) return { itemId, name: item.name, status: "skipped", message: "Bilder nicht lesbar." };

  const plan = await planProductPhoto(buffers);
  if (plan.kind === "none") return { itemId, name: item.name, status: "skipped", message: plan.reason };

  let imageId: string;
  let status: UnifyStatus;
  if (plan.kind === "existing") {
    imageId = usable[plan.index].id;
    status = "existing";
  } else {
    const slot = slotLookup(tree).slot(item.category_id, item.subcategory_id);
    const jpeg = await generateProductPhoto(buffers[plan.sourceIndex], {
      name: item.name,
      category: categoryLabel(tree, item.subcategory_id ?? item.category_id),
      color: item.color_shade ?? item.primary_color,
      isShoes: slot === "shoes",
    });
    const staged = await stageImage(supabase, userId, jpeg);
    const minOrder = Math.min(0, ...roots.map((r) => r.sort_order)) - 1;
    // Erst als Nicht-Hauptbild übernehmen, danach Hauptbild umschalten (eindeutiger Index auf is_primary)
    const id = await commitStaged(supabase, { userId, itemId, stagingId: staged.stagingId, isPrimary: false, sortOrder: minOrder });
    if (!id) throw new Error("Produktfoto konnte nicht übernommen werden.");
    imageId = id;
    status = "generated";
  }

  await supabase.from("clothing_images").update({ is_primary: false }).eq("item_id", itemId).eq("is_primary", true).neq("id", imageId);
  await supabase.from("clothing_images").update({ is_primary: true }).eq("id", imageId);
  await supabase
    .from("clothing_items")
    .update({ ai_metadata: { ...meta, productPhoto: { status: "ok", imageId, generated: status === "generated", at: new Date().toISOString() } } })
    .eq("id", itemId);
  return { itemId, name: item.name, status };
}
