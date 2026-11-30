"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireUser } from "@/lib/auth";
import { WARDROBE_BUCKET } from "@/lib/db/images";
import { normalizeProductUrl } from "@/lib/import/url";
import { createClient } from "@/lib/supabase/server";
import { createItemSchema, type CreateItemInput, itemFieldsSchema, type ItemFields, type ItemFieldsInput } from "@/lib/wardrobe/schema";
import { commitStaged } from "@/lib/wardrobe/staging";
import { STATUS_KEYS, SEASON_KEYS } from "@/lib/wardrobe/vocabulary";

export type ActionResult<T = undefined> =
  | ({ ok: true } & (T extends undefined ? object : { data: T }))
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

const uuid = z.uuid();
const uuidList = z.array(z.uuid()).min(1).max(500);

function fieldErrors(err: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = String(issue.path[0] ?? "form");
    out[key] ??= issue.message;
  }
  return out;
}

function revalidateWardrobe(id?: string) {
  revalidatePath("/wardrobe");
  revalidatePath("/");
  if (id) revalidatePath(`/wardrobe/${id}`);
}

/** Prüft, dass Kategorie-IDs existieren und für den Nutzer sichtbar sind (System oder eigene). */
async function validateCategories(supabase: SupabaseClient, f: ItemFields): Promise<string | null> {
  const ids = [f.category_id, f.subcategory_id].filter((v): v is string => Boolean(v));
  if (!ids.length) return null;
  const { data } = await supabase.from("categories").select("id, parent_id").in("id", ids);
  const found = new Map((data ?? []).map((c) => [c.id, c.parent_id as string | null]));
  if (ids.some((id) => !found.has(id))) return "Die gewählte Kategorie existiert nicht.";
  if (f.subcategory_id && f.category_id && found.get(f.subcategory_id) !== f.category_id) {
    return "Die Unterkategorie gehört nicht zur gewählten Hauptkategorie.";
  }
  return null;
}

function toRow(f: ItemFields) {
  const { tags: _tags, ...rest } = f;
  void _tags;
  return { ...rest, product_url_normalized: normalizeProductUrl(f.product_url) };
}

/** Legt fehlende Tags an und setzt die Tag-Zuordnung eines Teils. */
async function setItemTags(supabase: SupabaseClient, userId: string, itemId: string, names: string[]) {
  await supabase.from("clothing_tags").delete().eq("item_id", itemId);
  if (!names.length) return;
  const { data: existing } = await supabase.from("tags").select("id, name");
  const byLower = new Map((existing ?? []).map((t) => [t.name.toLowerCase(), t.id as string]));
  const missing = names.filter((n) => !byLower.has(n.toLowerCase()));
  if (missing.length) {
    const { data: created } = await supabase
      .from("tags")
      .insert(missing.map((name) => ({ user_id: userId, name })))
      .select("id, name");
    for (const t of created ?? []) byLower.set(t.name.toLowerCase(), t.id);
  }
  const rows = names
    .map((n) => byLower.get(n.toLowerCase()))
    .filter((id): id is string => Boolean(id))
    .map((tag_id) => ({ item_id: itemId, tag_id, user_id: userId }));
  if (rows.length) await supabase.from("clothing_tags").insert(rows);
}

export async function createItem(input: CreateItemInput): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  const parsed = createItemSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Bitte prüfe die markierten Angaben.", fieldErrors: fieldErrors(parsed.error) };
  const { fields, stagingIds, primaryStagingId, source, aiMetadata } = parsed.data;

  const supabase = await createClient();
  const catError = await validateCategories(supabase, fields);
  if (catError) return { ok: false, error: catError, fieldErrors: { category_id: catError } };

  const { data: item, error } = await supabase
    .from("clothing_items")
    .insert({ ...toRow(fields), user_id: user.id, source, ai_metadata: aiMetadata })
    .select("id")
    .single();
  if (error || !item) return { ok: false, error: "Das Kleidungsstück konnte nicht gespeichert werden." };

  const warnings: string[] = [];
  const primary = primaryStagingId && stagingIds.includes(primaryStagingId) ? primaryStagingId : stagingIds[0];
  const sourceUrls = (aiMetadata.imageSources ?? {}) as Record<string, string | null>;
  for (const [i, stagingId] of stagingIds.entries()) {
    try {
      const src = sourceUrls[stagingId];
      await commitStaged(supabase, {
        userId: user.id,
        itemId: item.id,
        stagingId,
        isPrimary: stagingId === primary,
        sortOrder: i,
        sourceUrl: typeof src === "string" && /^https?:\/\//.test(src) ? src.slice(0, 2048) : null,
      });
    } catch (err) {
      console.error("[createItem] Bild", err);
      warnings.push("Ein Bild konnte nicht übernommen werden.");
    }
  }
  await setItemTags(supabase, user.id, item.id, fields.tags);
  revalidateWardrobe(item.id);
  return { ok: true, data: { id: item.id } };
}

export async function updateItem(id: string, input: ItemFieldsInput): Promise<ActionResult> {
  const user = await requireUser();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Ungültige ID." };
  const parsed = itemFieldsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Bitte prüfe die markierten Angaben.", fieldErrors: fieldErrors(parsed.error) };
  const supabase = await createClient();
  const catError = await validateCategories(supabase, parsed.data);
  if (catError) return { ok: false, error: catError, fieldErrors: { category_id: catError } };

  const { error, count } = await supabase
    .from("clothing_items")
    .update(toRow(parsed.data), { count: "exact" })
    .eq("id", id);
  if (error || !count) return { ok: false, error: "Die Änderungen konnten nicht gespeichert werden." };
  await setItemTags(supabase, user.id, id, parsed.data.tags);
  revalidateWardrobe(id);
  return { ok: true };
}

export async function setItemStatus(ids: string[], status: string): Promise<ActionResult> {
  await requireUser();
  const p = z.object({ ids: uuidList, status: z.enum(STATUS_KEYS) }).safeParse({ ids, status });
  if (!p.success) return { ok: false, error: "Ungültige Auswahl." };
  const supabase = await createClient();
  const { error } = await supabase.from("clothing_items").update({ status: p.data.status }).in("id", p.data.ids);
  if (error) return { ok: false, error: "Der Status konnte nicht geändert werden." };
  revalidateWardrobe(p.data.ids.length === 1 ? p.data.ids[0] : undefined);
  return { ok: true };
}

export async function setFavorite(id: string, favorite: boolean): Promise<ActionResult> {
  await requireUser();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Ungültige ID." };
  const supabase = await createClient();
  const { error } = await supabase.from("clothing_items").update({ is_favorite: Boolean(favorite) }).eq("id", id);
  if (error) return { ok: false, error: "Favorit konnte nicht gespeichert werden." };
  revalidateWardrobe(id);
  return { ok: true };
}

const bulkSchema = z.object({
  ids: uuidList,
  patch: z.object({
    category_id: z.uuid().nullable().optional(),
    subcategory_id: z.uuid().nullable().optional(),
    status: z.enum(STATUS_KEYS).optional(),
    is_favorite: z.boolean().optional(),
    addSeasons: z.array(z.enum(SEASON_KEYS)).max(4).optional(),
    addTags: z.array(z.string().trim().min(1).max(50)).max(10).optional(),
  }),
});

/** Stapelbearbeitung mehrerer Kleidungsstücke (Anforderung 7.4). */
export async function bulkUpdateItems(ids: string[], patch: z.input<typeof bulkSchema>["patch"]): Promise<ActionResult<{ updated: number }>> {
  const user = await requireUser();
  const p = bulkSchema.safeParse({ ids, patch });
  if (!p.success) return { ok: false, error: "Ungültige Stapelbearbeitung." };
  const supabase = await createClient();
  const { addSeasons, addTags, ...direct } = p.data.patch;

  if (direct.category_id !== undefined || direct.subcategory_id !== undefined) {
    const err = await validateCategories(supabase, {
      category_id: direct.category_id ?? null,
      subcategory_id: direct.subcategory_id ?? null,
    } as ItemFields);
    if (err) return { ok: false, error: err };
    // Wird nur die Hauptkategorie geändert, passt die alte Unterkategorie nicht mehr
    if (direct.category_id !== undefined && direct.subcategory_id === undefined) direct.subcategory_id = null;
  }

  if (Object.keys(direct).length) {
    const { error } = await supabase.from("clothing_items").update(direct).in("id", p.data.ids);
    if (error) return { ok: false, error: "Die Änderungen konnten nicht gespeichert werden." };
  }
  if (addSeasons?.length) {
    const { data } = await supabase.from("clothing_items").select("id, seasons").in("id", p.data.ids);
    for (const row of data ?? []) {
      const merged = [...new Set([...(row.seasons as string[]), ...addSeasons])];
      await supabase.from("clothing_items").update({ seasons: merged }).eq("id", row.id);
    }
  }
  if (addTags?.length) {
    const { data: existing } = await supabase.from("clothing_tags").select("item_id, tags(name)").in("item_id", p.data.ids);
    const current = new Map<string, string[]>();
    for (const r of (existing ?? []) as unknown as { item_id: string; tags: { name: string } | null }[]) {
      current.set(r.item_id, [...(current.get(r.item_id) ?? []), ...(r.tags ? [r.tags.name] : [])]);
    }
    for (const id of p.data.ids) {
      const names = [...new Map([...(current.get(id) ?? []), ...addTags].map((n) => [n.toLowerCase(), n])).values()];
      await setItemTags(supabase, user.id, id, names);
    }
  }
  revalidateWardrobe();
  return { ok: true, data: { updated: p.data.ids.length } };
}

/** Löscht Teile endgültig inkl. Bilddateien. (Archivieren = Status „archived“.) */
export async function deleteItems(ids: string[]): Promise<ActionResult<{ deleted: number }>> {
  await requireUser();
  const p = uuidList.safeParse(ids);
  if (!p.success) return { ok: false, error: "Ungültige Auswahl." };
  const supabase = await createClient();
  const { data: images } = await supabase.from("clothing_images").select("storage_path").in("item_id", p.data);
  const { error, count } = await supabase.from("clothing_items").delete({ count: "exact" }).in("id", p.data);
  if (error) return { ok: false, error: "Die Teile konnten nicht gelöscht werden." };
  const paths = (images ?? []).map((i) => i.storage_path as string);
  for (let i = 0; i < paths.length; i += 500) {
    await supabase.storage.from(WARDROBE_BUCKET).remove(paths.slice(i, i + 500));
  }
  revalidateWardrobe();
  return { ok: true, data: { deleted: count ?? 0 } };
}

/** Dupliziert ein Teil inkl. Bilder und Tags (z. B. dieselbe Hose in anderer Farbe). */
export async function duplicateItem(id: string): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Ungültige ID." };
  const supabase = await createClient();
  const { data: src } = await supabase.from("clothing_items").select("*, clothing_images(*), clothing_tags(tags(name))").eq("id", id).maybeSingle();
  if (!src) return { ok: false, error: "Das Teil wurde nicht gefunden." };

  const {
    id: _id, created_at: _c, updated_at: _u, search_vector: _s, clothing_images, clothing_tags, wear_count: _w, last_worn_on: _l, ...rest
  } = src as Record<string, unknown>;
  void _id; void _c; void _u; void _s; void _w; void _l;
  const { data: copy, error } = await supabase
    .from("clothing_items")
    // Die Kopie ist ein eigenes Teil: Status startet neu (sonst erbt sie z. B. „In der Wäsche“)
    .insert({ ...rest, name: `${String(rest.name).slice(0, 190)} (Kopie)`, source: "manual", is_favorite: false, status: "available" })
    .select("id")
    .single();
  if (error || !copy) return { ok: false, error: "Das Teil konnte nicht dupliziert werden." };

  // Bilder kopieren: zuerst Originale, dann Varianten mit neuer Referenz
  const imgs = (clothing_images ?? []) as { id: string; storage_path: string; derived_from: string | null; [k: string]: unknown }[];
  const idMap = new Map<string, string>();
  for (const img of [...imgs.filter((i) => !i.derived_from), ...imgs.filter((i) => i.derived_from)]) {
    const newId = randomUUID();
    const file = img.storage_path.split("/").pop()!.replace(/^[0-9a-f-]{36}/, newId);
    const target = `${user.id}/items/${copy.id}/${file}`;
    const { error: cErr } = await supabase.storage.from(WARDROBE_BUCKET).copy(img.storage_path, target);
    if (cErr) continue;
    idMap.set(img.id, newId);
    const { id: _iid, created_at: _ic, item_id: _it, ...imgRest } = img;
    void _iid; void _ic; void _it;
    await supabase.from("clothing_images").insert({
      ...imgRest,
      id: newId,
      item_id: copy.id,
      storage_path: target,
      derived_from: img.derived_from ? (idMap.get(img.derived_from) ?? null) : null,
    });
  }
  const tagNames = ((clothing_tags ?? []) as { tags: { name: string } | null }[]).map((t) => t.tags?.name).filter((n): n is string => Boolean(n));
  await setItemTags(supabase, user.id, copy.id, tagNames);
  revalidateWardrobe();
  return { ok: true, data: { id: copy.id } };
}

export async function addStagedImages(itemId: string, stagingIds: string[]): Promise<ActionResult> {
  const user = await requireUser();
  const p = z.object({ itemId: z.uuid(), stagingIds: z.array(z.string().regex(/^[0-9a-f-]{36}-[0-9a-f]{16}$/)).min(1).max(8) }).safeParse({ itemId, stagingIds });
  if (!p.success) return { ok: false, error: "Ungültige Bilder." };
  const supabase = await createClient();
  const { data: item } = await supabase.from("clothing_items").select("id, clothing_images(id, is_primary, sort_order, derived_from)").eq("id", itemId).maybeSingle();
  if (!item) return { ok: false, error: "Das Teil wurde nicht gefunden." };
  const imgs = (item.clothing_images ?? []) as { is_primary: boolean; sort_order: number; derived_from: string | null }[];
  const hasPrimary = imgs.some((i) => i.is_primary);
  let order = Math.max(-1, ...imgs.map((i) => i.sort_order)) + 1;
  for (const [i, stagingId] of p.data.stagingIds.entries()) {
    await commitStaged(supabase, { userId: user.id, itemId, stagingId, isPrimary: !hasPrimary && i === 0, sortOrder: order++ });
  }
  revalidateWardrobe(itemId);
  return { ok: true };
}

export async function setPrimaryImage(itemId: string, imageId: string): Promise<ActionResult> {
  await requireUser();
  if (!uuid.safeParse(itemId).success || !uuid.safeParse(imageId).success) return { ok: false, error: "Ungültige ID." };
  const supabase = await createClient();
  const { data: img } = await supabase.from("clothing_images").select("id").eq("id", imageId).eq("item_id", itemId).is("derived_from", null).maybeSingle();
  if (!img) return { ok: false, error: "Bild nicht gefunden." };
  await supabase.from("clothing_images").update({ is_primary: false }).eq("item_id", itemId).eq("is_primary", true);
  const { error } = await supabase.from("clothing_images").update({ is_primary: true }).eq("id", imageId);
  if (error) return { ok: false, error: "Hauptbild konnte nicht gesetzt werden." };
  revalidateWardrobe(itemId);
  return { ok: true };
}

export async function deleteImage(itemId: string, imageId: string): Promise<ActionResult> {
  await requireUser();
  if (!uuid.safeParse(itemId).success || !uuid.safeParse(imageId).success) return { ok: false, error: "Ungültige ID." };
  const supabase = await createClient();
  const { data: rows } = await supabase
    .from("clothing_images")
    .select("id, storage_path, is_primary")
    .eq("item_id", itemId)
    .or(`id.eq.${imageId},derived_from.eq.${imageId}`);
  if (!rows?.length) return { ok: false, error: "Bild nicht gefunden." };
  const wasPrimary = rows.some((r) => r.id === imageId && r.is_primary);
  const { error } = await supabase.from("clothing_images").delete().eq("id", imageId);
  if (error) return { ok: false, error: "Bild konnte nicht gelöscht werden." };
  await supabase.storage.from(WARDROBE_BUCKET).remove(rows.map((r) => r.storage_path as string));
  if (wasPrimary) {
    const { data: next } = await supabase.from("clothing_images").select("id").eq("item_id", itemId).is("derived_from", null).order("sort_order").limit(1).maybeSingle();
    if (next) await supabase.from("clothing_images").update({ is_primary: true }).eq("id", next.id);
  }
  revalidateWardrobe(itemId);
  return { ok: true };
}

/** Prüft beim Bearbeiten auf mögliche Duplikate (z. B. nach Änderung von Marke/Modell). */
export async function checkDuplicates(input: { name: string; brand?: string | null; model?: string | null; color?: string | null; url?: string | null; excludeId?: string | null }) {
  await requireUser();
  const p = z
    .object({
      name: z.string().max(200),
      brand: z.string().max(120).nullable().optional(),
      model: z.string().max(120).nullable().optional(),
      color: z.string().max(60).nullable().optional(),
      url: z.string().max(2048).nullable().optional(),
      excludeId: z.uuid().nullable().optional(),
    })
    .safeParse(input);
  if (!p.success || !p.data.name.trim()) return [];
  const { findDuplicates } = await import("@/lib/db/wardrobe");
  return findDuplicates(await createClient(), p.data);
}

export type SearchActionResult =
  | { ok: true; query: string; explanation: string; notApplied: string | null }
  | { ok: false; error: string };

/** KI-gestützte Suche in natürlicher Sprache → Filter-URL. */
export async function interpretSearchQuery(query: string): Promise<SearchActionResult> {
  await requireUser();
  const q = z.string().trim().min(3).max(300).safeParse(query);
  if (!q.success) return { ok: false, error: "Bitte eine Suchanfrage mit mindestens 3 Zeichen eingeben." };
  const [{ interpretSearch }, { getFacets }, { getCategoryTree }, { serializeFilters }, { AiError }] = await Promise.all([
    import("@/lib/ai/search"),
    import("@/lib/db/wardrobe"),
    import("@/lib/db/categories"),
    import("@/lib/wardrobe/filters"),
    import("@/lib/ai/errors"),
  ]);
  try {
    const r = await interpretSearch(q.data, await getFacets(), await getCategoryTree());
    return { ok: true, query: serializeFilters(r.filters).toString(), explanation: r.explanation, notApplied: r.notApplied };
  } catch (err) {
    if (err instanceof AiError) return { ok: false, error: err.message };
    console.error("[search]", err);
    return { ok: false, error: "Die Suche konnte nicht ausgewertet werden." };
  }
}

/** Lädt die nächste Seite des Kleiderschranks mit denselben Filtern. */
export async function loadMoreItems(query: string, offset: number) {
  await requireUser();
  const off = z.number().int().min(0).max(100_000).safeParse(offset);
  if (!off.success || query.length > 4000) return { items: [], total: 0 };
  const [{ parseFilters }, { listItems }] = await Promise.all([import("@/lib/wardrobe/filters"), import("@/lib/db/wardrobe")]);
  return listItems(parseFilters(new URLSearchParams(query)), off.data);
}

// ---------------------------------------------------------------------------
// Einheitliche Produktfotos (einzeln, weißer Hintergrund) für vorhandene Teile
// ---------------------------------------------------------------------------

export type UnifyActionResult =
  | { ok: true; results: { itemId: string; name: string; status: "existing" | "generated" | "already" | "skipped"; message?: string }[] }
  | { ok: false; error: string };

/** Verarbeitet bis zu 3 Teile pro Aufruf (die Oberfläche ruft in Etappen auf und zeigt den Fortschritt). */
export async function unifyItemPhotos(ids: string[], force = false): Promise<UnifyActionResult> {
  const user = await requireUser();
  const p = z.array(z.uuid()).min(1).max(3).safeParse(ids);
  if (!p.success) return { ok: false, error: "Ungültige Auswahl." };
  const [{ unifyItemPhoto }, { getCategoryTree }, { AiError }] = await Promise.all([
    import("@/lib/wardrobe/unify-photos"),
    import("@/lib/db/categories"),
    import("@/lib/ai/errors"),
  ]);
  const supabase = await createClient();
  const tree = await getCategoryTree();
  const results = [];
  for (const id of p.data) {
    try {
      results.push(await unifyItemPhoto(supabase, user.id, id, tree, Boolean(force)));
    } catch (err) {
      if (err instanceof AiError && ["budget", "disabled", "not_configured"].includes(err.code)) return { ok: false, error: err.message };
      console.error("[unify-photos]", err);
      results.push({ itemId: id, name: "", status: "skipped" as const, message: err instanceof AiError ? err.message : "Fehler bei der Verarbeitung." });
    }
    revalidateWardrobe(id);
  }
  return { ok: true, results };
}

/** Teile mit Bildern, die noch kein einheitliches Produktfoto haben. */
export async function listItemsNeedingPhoto(): Promise<{ id: string; name: string }[]> {
  await requireUser();
  const supabase = await createClient();
  const { data } = await supabase
    .from("clothing_items")
    .select("id, name, ai_metadata, clothing_images!inner(id)")
    .neq("status", "archived")
    .order("created_at", { ascending: false })
    .limit(500);
  return (data ?? [])
    .filter((r) => ((r.ai_metadata as { productPhoto?: { status?: string } } | null)?.productPhoto?.status ?? null) !== "ok")
    .map((r) => ({ id: r.id as string, name: r.name as string }));
}
