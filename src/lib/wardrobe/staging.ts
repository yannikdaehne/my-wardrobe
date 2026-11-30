import "server-only";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { WARDROBE_BUCKET } from "@/lib/db/images";
import { processImage } from "@/lib/images/process";

/**
 * Zwischenablage für Bilder vor dem Speichern eines Kleidungsstücks.
 * Pfad: <user_id>/staging/<stagingId>/<variante>-<breite>x<höhe>.<ext>
 * Die stagingId enthält den Wahrnehmungs-Hash (uuid-hash), sodass beim Speichern alle
 * Metadaten aus dem Speicher selbst gelesen werden – nicht aus Client-Angaben.
 */

export type StagedImage = {
  stagingId: string;
  perceptualHash: string;
  width: number;
  height: number;
};

const STAGING_RE = /^[0-9a-f-]{36}-([0-9a-f]{16})$/;

export function isStagingId(id: string) {
  return STAGING_RE.test(id);
}

export async function stageImage(supabase: SupabaseClient, userId: string, input: Buffer): Promise<StagedImage & { processed: Awaited<ReturnType<typeof processImage>> }> {
  const processed = await processImage(input);
  const stagingId = `${randomUUID()}-${processed.perceptualHash}`;
  const base = `${userId}/staging/${stagingId}`;
  const ext = processed.original.mime === "image/png" ? "png" : "jpg";
  const files = [
    { path: `${base}/original-${processed.original.width}x${processed.original.height}.${ext}`, data: processed.original.data, mime: processed.original.mime },
    { path: `${base}/display-${processed.display.width}x${processed.display.height}.webp`, data: processed.display.data, mime: processed.display.mime },
    { path: `${base}/thumbnail-${processed.thumbnail.width}x${processed.thumbnail.height}.webp`, data: processed.thumbnail.data, mime: processed.thumbnail.mime },
  ];
  const results = await Promise.all(
    files.map((f) =>
      supabase.storage.from(WARDROBE_BUCKET).upload(f.path, f.data, { contentType: f.mime, upsert: false, cacheControl: "31536000" }),
    ),
  );
  const failed = results.find((r) => r.error);
  if (failed) {
    await supabase.storage.from(WARDROBE_BUCKET).remove(files.map((f) => f.path));
    throw new Error(`Upload fehlgeschlagen: ${failed.error?.message}`);
  }
  return {
    stagingId,
    perceptualHash: processed.perceptualHash,
    width: processed.original.width,
    height: processed.original.height,
    processed,
  };
}

type StagedFile = { name: string; kind: "original" | "display" | "thumbnail"; width: number; height: number; mime: string };

const FILE_RE = /^(original|display|thumbnail)-(\d{1,5})x(\d{1,5})\.(jpg|png|webp)$/;
const MIME: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };

export async function listStaged(supabase: SupabaseClient, userId: string, stagingId: string): Promise<StagedFile[]> {
  if (!isStagingId(stagingId)) return [];
  const { data } = await supabase.storage.from(WARDROBE_BUCKET).list(`${userId}/staging/${stagingId}`, { limit: 10 });
  const out: StagedFile[] = [];
  for (const f of data ?? []) {
    const m = FILE_RE.exec(f.name);
    if (m) out.push({ name: f.name, kind: m[1] as StagedFile["kind"], width: Number(m[2]), height: Number(m[3]), mime: MIME[m[4]] });
  }
  return out;
}

export async function stagedUrls(supabase: SupabaseClient, userId: string, stagingId: string) {
  const files = await listStaged(supabase, userId, stagingId);
  const paths = files.filter((f) => f.kind !== "original").map((f) => `${userId}/staging/${stagingId}/${f.name}`);
  const { data } = await supabase.storage.from(WARDROBE_BUCKET).createSignedUrls(paths, 3600);
  const byKind: Record<string, string> = {};
  for (const s of data ?? []) {
    const f = files.find((x) => s.path?.endsWith(x.name));
    if (f && s.signedUrl) byKind[f.kind] = s.signedUrl;
  }
  return { displayUrl: byKind.display ?? null, thumbnailUrl: byKind.thumbnail ?? null };
}

/**
 * Verschiebt die Bilder aus der Zwischenablage zum Kleidungsstück und legt die
 * Datenbankeinträge an (Original + abgeleitete Varianten).
 */
export async function commitStaged(
  supabase: SupabaseClient,
  opts: { userId: string; itemId: string; stagingId: string; isPrimary: boolean; sortOrder: number; sourceUrl?: string | null },
): Promise<string | null> {
  const { userId, itemId, stagingId } = opts;
  const match = STAGING_RE.exec(stagingId);
  if (!match) return null;
  const phash = match[1];
  const files = await listStaged(supabase, userId, stagingId);
  const original = files.find((f) => f.kind === "original");
  if (!original) return null;

  const imageId = randomUUID();
  const moved: Record<string, StagedFile & { path: string }> = {};
  for (const f of files) {
    const ext = f.name.split(".").pop();
    const target = `${userId}/items/${itemId}/${imageId}-${f.kind}.${ext}`;
    const { error } = await supabase.storage.from(WARDROBE_BUCKET).move(`${userId}/staging/${stagingId}/${f.name}`, target);
    if (error) throw new Error(`Bild konnte nicht übernommen werden: ${error.message}`);
    moved[f.kind] = { ...f, path: target };
  }

  const { error } = await supabase.from("clothing_images").insert({
    id: imageId,
    user_id: userId,
    item_id: itemId,
    storage_path: moved.original.path,
    kind: "original",
    mime_type: moved.original.mime,
    width: moved.original.width,
    height: moved.original.height,
    is_primary: opts.isPrimary,
    sort_order: opts.sortOrder,
    source_url: opts.sourceUrl ?? null,
    perceptual_hash: phash,
  });
  if (error) throw new Error(`Bild konnte nicht gespeichert werden: ${error.message}`);

  const derived = (["display", "thumbnail"] as const)
    .filter((k) => moved[k])
    .map((k) => ({
      user_id: userId,
      item_id: itemId,
      storage_path: moved[k].path,
      kind: k,
      derived_from: imageId,
      mime_type: moved[k].mime,
      width: moved[k].width,
      height: moved[k].height,
      sort_order: opts.sortOrder,
    }));
  if (derived.length) {
    const { error: dErr } = await supabase.from("clothing_images").insert(derived);
    if (dErr) throw new Error(`Bildvarianten konnten nicht gespeichert werden: ${dErr.message}`);
  }
  return imageId;
}

export async function discardStaged(supabase: SupabaseClient, userId: string, stagingId: string) {
  const files = await listStaged(supabase, userId, stagingId);
  if (files.length) {
    await supabase.storage.from(WARDROBE_BUCKET).remove(files.map((f) => `${userId}/staging/${stagingId}/${f.name}`));
  }
}
