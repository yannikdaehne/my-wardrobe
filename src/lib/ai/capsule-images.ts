import "server-only";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { WARDROBE_BUCKET } from "@/lib/db/images";
import { type CapsuleGap, type CapsuleSeason, exampleImagePrompt } from "@/lib/shopping/capsule-wardrobe";
import { createClient } from "@/lib/supabase/server";
import { CAPSULE_WARDROBE_FEATURE, type StoredCapsule } from "./capsule-wardrobe";
import { beginImageCall, logImageUsage } from "./client";
import { AiError } from "./errors";
import { generateImageWithGemini } from "./image/gemini";

/**
 * Beispielbilder für fehlende Teile der Capsule (Google Gemini, ca. 0,034 USD je Bild): freigestelltes Produktfoto
 * nach Bezeichnung, Art und Farbe – nur zur Veranschaulichung, kein echtes Produkt (in der Oberfläche als „Beispiel (KI)“
 * gekennzeichnet). Ablage privat unter <user>/capsule/<saison>-<uuid>.jpg; beim Neu-Erstellen der Capsule gelöscht.
 */

const CONCURRENCY = 6;
const pathRe = (userId: string) => new RegExp(`^${userId}/capsule/(cold|warm)-[0-9a-f-]{36}\\.jpg$`);

/** Bilder einer früheren Capsule entfernen (nur eigener capsule-Ordner). */
export async function removeCapsuleImages(userId: string, gaps: { image?: string | null }[] | undefined) {
  const re = pathRe(userId);
  const own = (gaps ?? []).map((g) => g.image).filter((p): p is string => !!p && re.test(p));
  if (!own.length) return;
  const supabase = await createClient();
  await supabase.storage.from(WARDROBE_BUCKET).remove(own);
}

async function generateOne(userId: string, season: CapsuleSeason, gap: CapsuleGap, department: "men" | "women" | null): Promise<string | null> {
  // Wirft bei fehlender Einrichtung, Kostenlimit oder Ratenlimit → dann bricht die ganze Runde ab
  const { apiKey, model } = await beginImageCall("capsule_image");
  const started = Date.now();
  let result;
  try {
    result = await generateImageWithGemini({ apiKey, model, prompt: exampleImagePrompt(gap, department), references: [], aspectRatio: "3:4" });
  } catch (err) {
    const refused = err instanceof AiError && err.code === "refused";
    await logImageUsage({ userId, feature: "capsule_image", model, status: refused ? "refused" : "error", images: 0, durationMs: Date.now() - started });
    console.error("[capsule-image]", gap.label, (err as Error).message);
    if (err instanceof AiError && ["not_configured", "rate_limited"].includes(err.code)) throw err;
    return null;
  }
  await logImageUsage({ userId, feature: "capsule_image", model, status: "success", images: 1, durationMs: Date.now() - started, requestId: result.requestId });
  try {
    const jpeg = await sharp(Buffer.from(result.image.data, "base64"), { limitInputPixels: 40_000_000 })
      .flatten({ background: "#ffffff" })
      .resize({ width: 600, height: 800, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 84, mozjpeg: true })
      .toBuffer();
    const path = `${userId}/capsule/${season}-${randomUUID()}.jpg`;
    const supabase = await createClient();
    const { error } = await supabase.storage.from(WARDROBE_BUCKET).upload(path, jpeg, { contentType: "image/jpeg", upsert: false });
    return error ? null : path;
  } catch (err) {
    console.error("[capsule-image] Speichern", (err as Error).message);
    return null;
  }
}

/**
 * Erzeugt fehlende Beispielbilder der gespeicherten Capsule (parallel) und speichert die Pfade.
 * Gibt zurück, wie viele Bilder jetzt vorhanden sind bzw. fehlen.
 */
export async function generateCapsuleImages(userId: string, season: CapsuleSeason, department: "men" | "women" | null): Promise<{ done: number; failed: number }> {
  const supabase = await createClient();
  const { data } = await supabase.from("analysis_cache").select("result").eq("feature", CAPSULE_WARDROBE_FEATURE).eq("cache_key", season).maybeSingle();
  const stored = data?.result as StoredCapsule | undefined;
  if (!stored?.missing?.length) return { done: 0, failed: 0 };

  const todo = stored.missing.filter((g) => !g.image);
  const results = new Map<string, string | null>();
  let next = 0;
  let fatal: unknown = null;
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, todo.length) }, async () => {
      while (next < todo.length && !fatal) {
        const g = todo[next++];
        try {
          results.set(g.key, await generateOne(userId, season, g, department));
        } catch (err) {
          fatal = err;
        }
      }
    }),
  );

  // Erneut lesen: Wurde die Capsule inzwischen neu erstellt, gehören die Bilder nicht mehr dazu
  const { data: fresh } = await supabase.from("analysis_cache").select("result").eq("feature", CAPSULE_WARDROBE_FEATURE).eq("cache_key", season).maybeSingle();
  const current = fresh?.result as StoredCapsule | undefined;
  const made = [...results.values()].filter((p): p is string => !!p);
  if (!current || current.createdAt !== stored.createdAt) {
    if (made.length) await supabase.storage.from(WARDROBE_BUCKET).remove(made);
    return { done: 0, failed: 0 };
  }
  const missing = current.missing.map((g) => (results.get(g.key) ? { ...g, image: results.get(g.key)! } : g));
  if (made.length) {
    await supabase.from("analysis_cache").update({ result: { ...current, missing } }).eq("feature", CAPSULE_WARDROBE_FEATURE).eq("cache_key", season);
  }
  if (fatal && !made.length) throw fatal;
  const done = missing.filter((g) => g.image).length;
  return { done, failed: missing.length - done };
}
