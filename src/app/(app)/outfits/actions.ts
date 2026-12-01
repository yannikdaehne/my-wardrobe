"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireUser } from "@/lib/auth";
import { checkOutfit } from "@/lib/outfits/slots";
import { feedbackSchema, type FeedbackInput, markWornSchema, type MarkWornInput, saveOutfitSchema, type SaveOutfitInput } from "@/lib/outfits/schema";
import { WARDROBE_BUCKET } from "@/lib/db/images";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "../wardrobe/actions";

const uuid = z.uuid();

function revalidateOutfits(id?: string) {
  revalidatePath("/outfits");
  revalidatePath("/");
  if (id) revalidatePath(`/outfits/${id}`);
}

function firstError(err: z.ZodError) {
  return err.issues[0]?.message ?? "Ungültige Eingabe.";
}

/** Prüft, dass alle Teile existieren und dem Nutzer gehören (RLS) und nicht archiviert sind. */
async function validateItems(supabase: SupabaseClient, ids: string[]): Promise<string | null> {
  const { data } = await supabase.from("clothing_items").select("id, status").in("id", ids);
  const found = new Map((data ?? []).map((r) => [r.id as string, r.status as string]));
  if (ids.some((id) => !found.has(id))) return "Mindestens ein Teil existiert nicht mehr.";
  if (ids.some((id) => found.get(id) === "archived")) return "Archivierte Teile können nicht in Outfits verwendet werden.";
  return null;
}

async function validateCollections(supabase: SupabaseClient, ids: string[]): Promise<boolean> {
  if (!ids.length) return true;
  const { data } = await supabase.from("outfit_collections").select("id").in("id", ids);
  return (data ?? []).length === new Set(ids).size;
}

async function setCollections(supabase: SupabaseClient, userId: string, outfitId: string, ids: string[]) {
  await supabase.from("outfit_collection_items").delete().eq("outfit_id", outfitId);
  if (ids.length) {
    await supabase
      .from("outfit_collection_items")
      .insert([...new Set(ids)].map((collection_id) => ({ collection_id, outfit_id: outfitId, user_id: userId })));
  }
}

export async function saveOutfit(input: SaveOutfitInput): Promise<ActionResult<{ id: string; problems: string[] }>> {
  const user = await requireUser();
  const parsed = saveOutfitSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const v = parsed.data;

  const check = checkOutfit(v.items);
  // Doppelte Teile oder Überzahl sind immer Fehler; nur fehlende Pflichtteile darf man bewusst in Kauf nehmen.
  const hard = check.problems.filter((p) => /mehrfach|Zu viele|Höchstens/.test(p));
  if (hard.length) return { ok: false, error: hard[0] };
  if (!check.complete && !v.allowIncomplete) {
    return { ok: false, error: `Das Outfit ist unvollständig: ${check.problems.join(" ")}` };
  }
  if (v.temp_min_c != null && v.temp_max_c != null && v.temp_min_c > v.temp_max_c) {
    return { ok: false, error: "Die Mindesttemperatur ist höher als die Höchsttemperatur." };
  }

  const supabase = await createClient();
  const itemErr = await validateItems(supabase, v.items.map((i) => i.itemId));
  if (itemErr) return { ok: false, error: itemErr };
  if (!(await validateCollections(supabase, v.collectionIds))) return { ok: false, error: "Eine Sammlung existiert nicht." };

  const row = {
    name: v.name,
    description: v.description,
    notes: v.notes,
    rationale: v.rationale,
    occasions: v.occasions,
    seasons: v.seasons,
    styles: v.styles,
    formality: v.formality,
    temp_min_c: v.temp_min_c,
    temp_max_c: v.temp_max_c,
  };

  let outfitId = v.id;
  if (outfitId) {
    const { data, error } = await supabase.from("outfits").update(row).eq("id", outfitId).select("id").maybeSingle();
    if (error || !data) return { ok: false, error: "Das Outfit konnte nicht gespeichert werden." };
    await supabase.from("outfit_items").delete().eq("outfit_id", outfitId);
  } else {
    const { data, error } = await supabase
      .from("outfits")
      .insert({
        ...row,
        user_id: user.id,
        source: v.source,
        ai_metadata: v.source !== "manual" && v.aiMeta ? { ...v.aiMeta, generated: true } : {},
      })
      .select("id")
      .single();
    if (error || !data) return { ok: false, error: "Das Outfit konnte nicht gespeichert werden." };
    outfitId = data.id as string;
  }

  const { error: itemsError } = await supabase
    .from("outfit_items")
    .insert(v.items.map((it, position) => ({ outfit_id: outfitId, item_id: it.itemId, user_id: user.id, slot: it.slot, position })));
  if (itemsError) {
    if (!v.id) await supabase.from("outfits").delete().eq("id", outfitId);
    return { ok: false, error: "Die Teile des Outfits konnten nicht gespeichert werden." };
  }
  await setCollections(supabase, user.id, outfitId!, v.collectionIds);
  revalidateOutfits(outfitId);
  return { ok: true, data: { id: outfitId!, problems: check.problems } };
}

export async function deleteOutfit(id: string): Promise<ActionResult> {
  const user = await requireUser();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Ungültige ID." };
  const supabase = await createClient();
  const { data: before } = await supabase.from("outfits").select("ai_metadata").eq("id", id).maybeSingle();
  const { error } = await supabase.from("outfits").delete().eq("id", id);
  if (error) return { ok: false, error: "Das Outfit konnte nicht gelöscht werden." };
  // KI-Model-Bild mit entfernen
  const vis = (before?.ai_metadata as { visualization?: { path?: string } } | null)?.visualization;
  if (vis?.path?.startsWith(`${user.id}/outfits/${id}/`)) await supabase.storage.from(WARDROBE_BUCKET).remove([vis.path]);
  revalidateOutfits();
  return { ok: true };
}

export async function duplicateOutfit(id: string): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Ungültige ID." };
  const supabase = await createClient();
  const { data: src } = await supabase
    .from("outfits")
    .select("*, outfit_items(item_id, slot, position), outfit_collection_items(collection_id)")
    .eq("id", id)
    .maybeSingle();
  if (!src) return { ok: false, error: "Das Outfit wurde nicht gefunden." };
  const {
    id: _id, created_at: _c, updated_at: _u, wear_count: _w, last_worn_on: _l, outfit_items, outfit_collection_items, ...rest
  } = src as Record<string, unknown>;
  void _id; void _c; void _u; void _w; void _l;
  // Das KI-Model-Bild gehört zum Original (eigener Speicherpfad) und wird nicht mitkopiert
  const meta = { ...((rest.ai_metadata as Record<string, unknown> | null) ?? {}) };
  delete meta.visualization;
  const { data: copy, error } = await supabase
    .from("outfits")
    .insert({ ...rest, ai_metadata: meta, name: `${String(rest.name).slice(0, 190)} (Kopie)`, is_favorite: false, rating: null, source: "manual" })
    .select("id")
    .single();
  if (error || !copy) return { ok: false, error: "Das Outfit konnte nicht dupliziert werden." };
  const items = (outfit_items ?? []) as { item_id: string; slot: string; position: number }[];
  if (items.length) {
    await supabase.from("outfit_items").insert(items.map((i) => ({ ...i, outfit_id: copy.id, user_id: user.id })));
  }
  const cols = ((outfit_collection_items ?? []) as { collection_id: string }[]).map((c) => c.collection_id);
  await setCollections(supabase, user.id, copy.id as string, cols);
  revalidateOutfits();
  return { ok: true, data: { id: copy.id as string } };
}

export async function setOutfitFavorite(id: string, favorite: boolean): Promise<ActionResult> {
  await requireUser();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Ungültige ID." };
  const supabase = await createClient();
  const { error } = await supabase.from("outfits").update({ is_favorite: Boolean(favorite) }).eq("id", id);
  if (error) return { ok: false, error: "Konnte nicht gespeichert werden." };
  revalidateOutfits(id);
  return { ok: true };
}

export async function rateOutfit(id: string, rating: number | null): Promise<ActionResult> {
  await requireUser();
  const r = z.number().int().min(1).max(5).nullable().safeParse(rating);
  if (!uuid.safeParse(id).success || !r.success) return { ok: false, error: "Ungültige Bewertung." };
  const supabase = await createClient();
  const { error } = await supabase.from("outfits").update({ rating: r.data }).eq("id", id);
  if (error) return { ok: false, error: "Konnte nicht gespeichert werden." };
  revalidateOutfits(id);
  return { ok: true };
}

export async function setOutfitCollectionsAction(id: string, collectionIds: string[]): Promise<ActionResult> {
  const user = await requireUser();
  const ids = z.array(z.uuid()).max(30).safeParse(collectionIds);
  if (!uuid.safeParse(id).success || !ids.success) return { ok: false, error: "Ungültige Auswahl." };
  const supabase = await createClient();
  if (!(await validateCollections(supabase, ids.data))) return { ok: false, error: "Eine Sammlung existiert nicht." };
  const { data: outfit } = await supabase.from("outfits").select("id").eq("id", id).maybeSingle();
  if (!outfit) return { ok: false, error: "Das Outfit wurde nicht gefunden." };
  await setCollections(supabase, user.id, id, ids.data);
  revalidateOutfits(id);
  return { ok: true };
}

/** Als getragen markieren; ausgewählte Teile optional direkt in die Wäsche (Trigger pflegen Zähler & Status). */
export async function markOutfitWorn(input: MarkWornInput): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = markWornSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const v = parsed.data;
  if (v.wornOn > new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)) {
    return { ok: false, error: "Das Datum liegt in der Zukunft – zum Planen dient später der Kalender." };
  }
  const supabase = await createClient();
  const { data: rows } = await supabase.from("outfit_items").select("item_id").eq("outfit_id", v.outfitId);
  const inOutfit = new Set((rows ?? []).map((r) => r.item_id as string));
  if (!inOutfit.size || v.itemIds.some((i) => !inOutfit.has(i))) return { ok: false, error: "Die Teile gehören nicht zu diesem Outfit." };

  const { data: wear, error } = await supabase
    .from("outfit_wear_history")
    .insert({ user_id: user.id, outfit_id: v.outfitId, worn_on: v.wornOn, notes: v.notes })
    .select("id")
    .single();
  if (error || !wear) return { ok: false, error: "Konnte nicht gespeichert werden." };
  const laundry = new Set(v.laundryItemIds);
  const { error: itemsError } = await supabase.from("wear_history_items").insert(
    [...new Set(v.itemIds)].map((item_id) => ({ wear_id: wear.id, item_id, user_id: user.id, sent_to_laundry: laundry.has(item_id) })),
  );
  if (itemsError) {
    await supabase.from("outfit_wear_history").delete().eq("id", wear.id);
    return { ok: false, error: "Konnte nicht gespeichert werden." };
  }
  revalidateOutfits(v.outfitId);
  revalidatePath("/wardrobe");
  return { ok: true };
}

export async function deleteWearEntry(outfitId: string, wearId: string): Promise<ActionResult> {
  await requireUser();
  if (!uuid.safeParse(outfitId).success || !uuid.safeParse(wearId).success) return { ok: false, error: "Ungültige ID." };
  const supabase = await createClient();
  const { error } = await supabase.from("outfit_wear_history").delete().eq("id", wearId).eq("outfit_id", outfitId);
  if (error) return { ok: false, error: "Konnte nicht gelöscht werden." };
  revalidateOutfits(outfitId);
  revalidatePath("/wardrobe");
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Sammlungen
// ---------------------------------------------------------------------------

const collectionName = z.string().trim().min(1, { error: "Bitte einen Namen angeben." }).max(80);

export async function createCollection(name: string): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  const n = collectionName.safeParse(name);
  if (!n.success) return { ok: false, error: firstError(n.error) };
  const supabase = await createClient();
  const { data: last } = await supabase.from("outfit_collections").select("sort_order").order("sort_order", { ascending: false }).limit(1).maybeSingle();
  const { data, error } = await supabase
    .from("outfit_collections")
    .insert({ user_id: user.id, name: n.data, sort_order: ((last?.sort_order as number | undefined) ?? 0) + 1 })
    .select("id")
    .single();
  if (error) return { ok: false, error: error.code === "23505" ? "Eine Sammlung mit diesem Namen gibt es schon." : "Konnte nicht angelegt werden." };
  revalidateOutfits();
  return { ok: true, data: { id: data.id as string } };
}

export async function renameCollection(id: string, name: string): Promise<ActionResult> {
  await requireUser();
  const n = collectionName.safeParse(name);
  if (!uuid.safeParse(id).success || !n.success) return { ok: false, error: n.success ? "Ungültige ID." : firstError(n.error) };
  const supabase = await createClient();
  const { error } = await supabase.from("outfit_collections").update({ name: n.data }).eq("id", id);
  if (error) return { ok: false, error: error.code === "23505" ? "Eine Sammlung mit diesem Namen gibt es schon." : "Konnte nicht umbenannt werden." };
  revalidateOutfits();
  return { ok: true };
}

export async function deleteCollection(id: string): Promise<ActionResult> {
  await requireUser();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Ungültige ID." };
  const supabase = await createClient();
  const { error } = await supabase.from("outfit_collections").delete().eq("id", id);
  if (error) return { ok: false, error: "Konnte nicht gelöscht werden." };
  revalidateOutfits();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Feedback (Grundlage für gelernte Präferenzen)
// ---------------------------------------------------------------------------

export async function submitOutfitFeedback(input: FeedbackInput): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = feedbackSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const v = parsed.data;
  if (!v.reaction && !v.comment) return { ok: false, error: "Bitte eine Reaktion oder einen Kommentar angeben." };
  const supabase = await createClient();
  const itemErr = await validateItems(supabase, v.itemIds);
  if (itemErr && !/archiviert/i.test(itemErr)) return { ok: false, error: itemErr };
  const { error } = await supabase.from("outfit_feedback").insert({
    user_id: user.id,
    outfit_id: v.outfitId,
    item_ids: v.itemIds,
    reaction: v.reaction,
    comment: v.comment,
    // Abgelehnte Vorschläge merken, damit der Generator sie nicht erneut anbietet
    rejected_combinations: v.reaction === "dislike" ? [{ item_ids: v.itemIds, reason: v.comment }] : [],
  });
  if (error) return { ok: false, error: "Feedback konnte nicht gespeichert werden." };
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Outfit am KI-Model (Google Gemini, kostenpflichtig pro Bild)
// ---------------------------------------------------------------------------

/** Model (Mann/Frau) kommt immer aus dem Stilprofil (Mode-Abteilung), nie vom Client. */
export async function visualizeOutfitAction(id: string): Promise<ActionResult> {
  await requireUser();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Ungültige Anfrage." };
  const [{ visualizeOutfit }, { AiError }, { getDefaultModelType }, { MODEL_TYPE_MISSING }] = await Promise.all([
    import("@/lib/ai/outfit-visualization"),
    import("@/lib/ai/errors"),
    import("@/lib/db/style"),
    import("@/lib/style/personal"),
  ]);
  const modelType = await getDefaultModelType();
  if (!modelType) return { ok: false, error: MODEL_TYPE_MISSING };
  try {
    await visualizeOutfit(id, modelType);
  } catch (err) {
    if (err instanceof AiError) return { ok: false, error: err.message };
    console.error("[outfit-visualization]", err);
    return { ok: false, error: "Das Bild konnte nicht erzeugt werden." };
  }
  revalidateOutfits(id);
  return { ok: true };
}

export async function deleteVisualization(id: string): Promise<ActionResult> {
  const user = await requireUser();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Ungültige ID." };
  const supabase = await createClient();
  const { data } = await supabase.from("outfits").select("ai_metadata").eq("id", id).maybeSingle();
  if (!data) return { ok: false, error: "Das Outfit wurde nicht gefunden." };
  const meta = { ...((data.ai_metadata as Record<string, unknown> | null) ?? {}) };
  const vis = meta.visualization as { path?: string } | undefined;
  delete meta.visualization;
  const { error } = await supabase.from("outfits").update({ ai_metadata: meta }).eq("id", id);
  if (error) return { ok: false, error: "Konnte nicht entfernt werden." };
  if (vis?.path?.startsWith(`${user.id}/outfits/${id}/`)) await supabase.storage.from(WARDROBE_BUCKET).remove([vis.path]);
  revalidateOutfits(id);
  return { ok: true };
}

/** Übernimmt das vorläufige Model-Bild eines Generator-Vorschlags in das gespeicherte Outfit. */
export async function attachSuggestionVisualization(outfitId: string, path: string): Promise<ActionResult> {
  const user = await requireUser();
  if (!uuid.safeParse(outfitId).success || typeof path !== "string" || path.length > 300) return { ok: false, error: "Ungültige Anfrage." };
  const [{ attachVisualization }, { modelForFeature }, { getDefaultModelType }, { MODEL_TYPE_MISSING }] = await Promise.all([
    import("@/lib/ai/outfit-visualization"),
    import("@/lib/ai/models"),
    import("@/lib/db/style"),
    import("@/lib/style/personal"),
  ]);
  // Das Bild wurde mit dem Model aus dem Stilprofil erzeugt
  const modelType = await getDefaultModelType();
  if (!modelType) return { ok: false, error: MODEL_TYPE_MISSING };
  try {
    await attachVisualization(user.id, outfitId, path, modelType, modelForFeature("outfit_visualization"));
  } catch (err) {
    console.error("[outfit/attach-visualization]", err);
    return { ok: false, error: "Das Model-Bild konnte nicht übernommen werden." };
  }
  revalidateOutfits(outfitId);
  return { ok: true };
}
