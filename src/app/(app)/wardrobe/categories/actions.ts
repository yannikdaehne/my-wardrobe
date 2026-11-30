"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { SLOTS } from "@/lib/wardrobe/vocabulary";

export type CategoryActionState = { ok?: boolean; error?: string };

function slugify(name: string) {
  const s = name
    .toLowerCase()
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return s || "kategorie";
}

const nameSchema = z.string().trim().min(1, { error: "Bitte einen Namen angeben." }).max(80, { error: "Maximal 80 Zeichen." });

export async function createCategory(_prev: CategoryActionState, formData: FormData): Promise<CategoryActionState> {
  const user = await requireUser();
  const p = z
    .object({
      name: nameSchema,
      parentId: z.uuid().nullable(),
      slot: z.enum(Object.keys(SLOTS) as [keyof typeof SLOTS, ...(keyof typeof SLOTS)[]]).nullable(),
    })
    .safeParse({
      name: formData.get("name"),
      parentId: formData.get("parentId") || null,
      slot: formData.get("slot") || null,
    });
  if (!p.success) return { error: p.error.issues[0]?.message };

  const supabase = await createClient();
  if (p.data.parentId) {
    const { data: parent } = await supabase.from("categories").select("id, parent_id, default_slot").eq("id", p.data.parentId).maybeSingle();
    if (!parent || parent.parent_id) return { error: "Unterkategorien sind nur unter Hauptkategorien möglich." };
    p.data.slot ??= parent.default_slot;
  }
  const { error } = await supabase.from("categories").insert({
    user_id: user.id,
    parent_id: p.data.parentId,
    name: p.data.name,
    slug: `${slugify(p.data.name)}-${Math.random().toString(36).slice(2, 6)}`,
    default_slot: p.data.slot ?? "other",
    sort_order: 1000,
  });
  if (error) return { error: "Die Kategorie konnte nicht angelegt werden." };
  revalidatePath("/wardrobe", "layout");
  return { ok: true };
}

export async function renameCategory(id: string, name: string): Promise<CategoryActionState> {
  await requireUser();
  const p = z.object({ id: z.uuid(), name: nameSchema }).safeParse({ id, name });
  if (!p.success) return { error: p.error.issues[0]?.message };
  const supabase = await createClient();
  const { error, count } = await supabase.from("categories").update({ name: p.data.name }, { count: "exact" }).eq("id", p.data.id);
  if (error || !count) return { error: "Nur eigene Kategorien können umbenannt werden." };
  revalidatePath("/wardrobe", "layout");
  return { ok: true };
}

/** Löscht eine eigene Kategorie; betroffene Teile behalten ihren Eintrag (Kategorie wird leer). */
export async function deleteCategory(id: string): Promise<CategoryActionState> {
  await requireUser();
  if (!z.uuid().safeParse(id).success) return { error: "Ungültige ID." };
  const supabase = await createClient();
  const { error, count } = await supabase.from("categories").delete({ count: "exact" }).eq("id", id);
  if (error || !count) return { error: "Nur eigene Kategorien können gelöscht werden." };
  revalidatePath("/wardrobe", "layout");
  return { ok: true };
}
