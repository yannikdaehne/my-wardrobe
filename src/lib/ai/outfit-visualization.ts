import "server-only";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import type { SupabaseClient } from "@supabase/supabase-js";
import { signImagePaths, WARDROBE_BUCKET } from "@/lib/db/images";
import { IMAGE_COLUMNS, type ImageRow, pickImagePath } from "@/lib/db/image-variants";
import type { Slot } from "@/lib/outfits/slots";
import { buildVisualizationPrompt, type ModelType, type VisualizationPiece } from "@/lib/outfits/visualization";
import { modelAppearanceText, toPersonalProfile } from "@/lib/style/personal";
import { createClient } from "@/lib/supabase/server";
import { beginImageCall, logImageUsage } from "./client";
import { AiError } from "./errors";
import { generateImageWithGemini, type ReferenceImage } from "./image/gemini";

const MAX_REFERENCES = 10; // Gemini: bis zu 10 Objekt-Referenzbilder

export type OutfitVisualization = {
  path: string;
  itemIds: string[];
  modelType: ModelType;
  model: string;
  createdAt: string;
};

type ItemRow = {
  id: string;
  name: string;
  primary_color: string | null;
  color_shade: string | null;
  pattern: string | null;
  materials: string[] | null;
  fit: string | null;
  status: string;
  clothing_images: ImageRow[];
};

/** Vorläufige Bilder ungespeicherter Vorschläge liegen hier (privat, Ordner des Nutzers). */
export const generatedPrefix = (userId: string) => `${userId}/generated/`;
const outfitPrefix = (userId: string, outfitId: string) => `${userId}/outfits/${outfitId}/`;

/** Neues Teil, das (noch) nicht im Schrank ist – z. B. aus „Outfit zu einem Teil“. */
export type VirtualPiece = {
  slot: Slot;
  /** Kurze Beschreibung, z. B. „Chino, schmal geschnitten – Baumwolle, knöchellang“ */
  name: string;
  color: string | null;
  /** Produktfoto als Vorlage (optional) */
  reference: Buffer | null;
};

const toReference = async (buf: Buffer): Promise<ReferenceImage> => ({
  mimeType: "image/jpeg",
  data: (
    await sharp(buf, { limitInputPixels: 40_000_000 })
      .flatten({ background: "#ffffff" })
      .resize({ width: 1024, height: 1024, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 85 })
      .toBuffer()
  ).toString("base64"),
});

/**
 * Kern: erzeugt ein Foto eines KI-Models, das genau diese Teile trägt (Google Gemini).
 * Ablauf wie bei allen KI-Funktionen: Anmeldung → Kostenlimit → Ratenlimit → Aufruf → Protokoll.
 */
async function renderOutfitImage(
  supabase: SupabaseClient,
  entries: { itemId: string; slot: Slot }[],
  modelType: ModelType,
  virtual: VirtualPiece[] = [],
): Promise<{ userId: string; jpeg: Buffer; model: string }> {
  if (entries.length + virtual.length < 2) throw new AiError("invalid_output", "Das Outfit braucht mindestens zwei Teile.");
  const { data } = entries.length
    ? await supabase
        .from("clothing_items")
        .select(`id, name, primary_color, color_shade, pattern, materials, fit, status, clothing_images(${IMAGE_COLUMNS})`)
        .in("id", entries.map((e) => e.itemId))
    : { data: [] };
  const byId = new Map(((data ?? []) as unknown as ItemRow[]).map((r) => [r.id, r]));
  // Nur eigene, existierende Teile (RLS) – nichts Fremdes oder Erfundenes an den Bilddienst
  if (entries.some((e) => !byId.has(e.itemId))) throw new AiError("invalid_output", "Mindestens ein Teil existiert nicht mehr.");

  // Vor dem kostenpflichtigen Teil: Schlüssel, Limit, Ratenlimit prüfen
  const { user, apiKey, model } = await beginImageCall("outfit_visualization");
  const { data: profile } = await supabase.from("style_preferences").select("height_cm, birth_year, body_type, model_appearance").maybeSingle();
  const personal = toPersonalProfile(profile as Record<string, unknown> | null);

  const references: ReferenceImage[] = [];
  const pieces: VisualizationPiece[] = [];
  for (const e of entries) {
    const it = byId.get(e.itemId)!;
    let imageIndex: number | null = null;
    const path = pickImagePath(it.clothing_images, "display");
    if (path && references.length < MAX_REFERENCES) {
      const { data: blob } = await supabase.storage.from(WARDROBE_BUCKET).download(path);
      if (blob) {
        references.push(await toReference(Buffer.from(await blob.arrayBuffer())));
        imageIndex = references.length;
      }
    }
    pieces.push({
      slot: e.slot,
      name: it.name,
      primary_color: it.primary_color,
      color_shade: it.color_shade,
      pattern: it.pattern,
      materials: it.materials ?? [],
      fit: it.fit,
      imageIndex,
    });
  }
  for (const v of virtual) {
    let imageIndex: number | null = null;
    if (v.reference && references.length < MAX_REFERENCES) {
      try {
        references.push(await toReference(v.reference));
        imageIndex = references.length;
      } catch {
        /* kein verwertbares Bild – Beschreibung genügt */
      }
    }
    pieces.push({ slot: v.slot, name: v.name, primary_color: v.color, color_shade: null, pattern: null, materials: [], fit: null, imageIndex });
  }

  const prompt = buildVisualizationPrompt(pieces, { modelType, heightCm: personal.height_cm, appearance: modelAppearanceText(personal, modelType) });
  const started = Date.now();
  let result;
  try {
    result = await generateImageWithGemini({ apiKey, model, prompt, references, aspectRatio: "3:4" });
  } catch (err) {
    await logImageUsage({ userId: user.id, feature: "outfit_visualization", model, status: err instanceof AiError && err.code === "refused" ? "refused" : "error", images: 0, durationMs: Date.now() - started });
    throw err;
  }
  await logImageUsage({ userId: user.id, feature: "outfit_visualization", model, status: "success", images: 1, durationMs: Date.now() - started, requestId: result.requestId });

  // Ergebnis prüfen und neu kodieren (entfernt Metadaten; fremde Formate werden abgewiesen)
  try {
    const jpeg = await sharp(Buffer.from(result.image.data, "base64"), { limitInputPixels: 40_000_000 })
      .resize({ width: 1536, height: 2048, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 88, mozjpeg: true })
      .toBuffer();
    return { userId: user.id, jpeg, model };
  } catch {
    throw new AiError("invalid_output", "Das erzeugte Bild war fehlerhaft. Bitte versuche es erneut.");
  }
}

async function upload(supabase: SupabaseClient, path: string, jpeg: Buffer) {
  const { error } = await supabase.storage.from(WARDROBE_BUCKET).upload(path, jpeg, { contentType: "image/jpeg", upsert: false });
  if (error) throw new Error(`Bild konnte nicht gespeichert werden: ${error.message}`);
}

async function setVisualization(supabase: SupabaseClient, userId: string, outfitId: string, meta: Record<string, unknown> | null, visualization: OutfitVisualization) {
  const { error } = await supabase.from("outfits").update({ ai_metadata: { ...(meta ?? {}), visualization } }).eq("id", outfitId);
  if (error) throw new Error("Das Bild konnte nicht beim Outfit gespeichert werden.");
  // Älteres Bild entfernen (nur eigene Pfade dieses Outfits)
  const previous = (meta?.visualization as OutfitVisualization | undefined)?.path;
  if (previous && previous !== visualization.path && previous.startsWith(outfitPrefix(userId, outfitId))) {
    await supabase.storage.from(WARDROBE_BUCKET).remove([previous]);
  }
}

/** Model-Bild für ein gespeichertes Outfit erzeugen und dort ablegen. */
export async function visualizeOutfit(outfitId: string, modelType: ModelType): Promise<OutfitVisualization> {
  const supabase = await createClient();
  const { data: outfit } = await supabase.from("outfits").select("id, ai_metadata, outfit_items(item_id, slot)").eq("id", outfitId).maybeSingle();
  if (!outfit) throw new AiError("invalid_output", "Das Outfit wurde nicht gefunden.");
  const entries = ((outfit.outfit_items ?? []) as { item_id: string; slot: string }[]).map((r) => ({ itemId: r.item_id, slot: r.slot as Slot }));
  const { userId, jpeg, model } = await renderOutfitImage(supabase, entries, modelType);
  const path = `${outfitPrefix(userId, outfitId)}model-${randomUUID()}.jpg`;
  await upload(supabase, path, jpeg);
  const visualization: OutfitVisualization = { path, itemIds: entries.map((e) => e.itemId), modelType, model, createdAt: new Date().toISOString() };
  try {
    await setVisualization(supabase, userId, outfitId, outfit.ai_metadata as Record<string, unknown> | null, visualization);
  } catch (err) {
    await supabase.storage.from(WARDROBE_BUCKET).remove([path]);
    throw err;
  }
  return visualization;
}

/** Model-Bild für einen noch nicht gespeicherten Vorschlag (vorläufig abgelegt). */
export async function visualizeSuggestion(entries: { itemId: string; slot: Slot }[], modelType: ModelType): Promise<{ path: string; url: string | null }> {
  const supabase = await createClient();
  const { userId, jpeg } = await renderOutfitImage(supabase, entries, modelType);
  const path = `${generatedPrefix(userId)}model-${randomUUID()}.jpg`;
  await upload(supabase, path, jpeg);
  const url = (await signImagePaths(supabase, [path])).get(path) ?? null;
  return { path, url };
}

/** Übernimmt ein vorläufiges Model-Bild in ein (gerade gespeichertes) Outfit. */
export async function attachVisualization(userId: string, outfitId: string, tempPath: string, modelType: ModelType, model: string) {
  if (!tempPath.startsWith(generatedPrefix(userId)) || tempPath.includes("..")) throw new Error("Ungültiger Bildpfad.");
  const supabase = await createClient();
  const { data: outfit } = await supabase.from("outfits").select("id, ai_metadata, outfit_items(item_id)").eq("id", outfitId).maybeSingle();
  if (!outfit) throw new Error("Das Outfit wurde nicht gefunden.");
  const path = `${outfitPrefix(userId, outfitId)}model-${randomUUID()}.jpg`;
  const { error } = await supabase.storage.from(WARDROBE_BUCKET).move(tempPath, path);
  if (error) throw new Error(`Bild konnte nicht übernommen werden: ${error.message}`);
  const itemIds = ((outfit.outfit_items ?? []) as { item_id: string }[]).map((r) => r.item_id);
  await setVisualization(supabase, userId, outfitId, outfit.ai_metadata as Record<string, unknown> | null, {
    path, itemIds, modelType, model, createdAt: new Date().toISOString(),
  });
}

/** Vorläufige Model-Bilder verwerfen (nur eigener generated-Ordner). */
export async function discardGenerated(userId: string, paths: string[]) {
  const own = paths.filter((p) => p.startsWith(generatedPrefix(userId)) && !p.includes(".."));
  if (!own.length) return;
  const supabase = await createClient();
  await supabase.storage.from(WARDROBE_BUCKET).remove(own);
}

/**
 * Model-Bild für „Outfit zu einem Teil“: eigenes Teil (mit Foto) plus neue Teile
 * (mit Produktfoto, falls abrufbar, sonst nach Beschreibung). Ablage unter <user>/shopping/.
 */
export async function visualizeShopOutfit(
  anchors: { itemId: string; slot: Slot }[],
  virtual: VirtualPiece[],
  modelType: ModelType,
): Promise<{ path: string; url: string | null; model: string }> {
  const supabase = await createClient();
  const { userId, jpeg, model } = await renderOutfitImage(supabase, anchors, modelType, virtual);
  const path = `${userId}/shopping/outfit-${randomUUID()}.jpg`;
  await upload(supabase, path, jpeg);
  const url = (await signImagePaths(supabase, [path])).get(path) ?? null;
  return { path, url, model };
}
