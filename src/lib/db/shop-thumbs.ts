import "server-only";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { signImagePaths, WARDROBE_BUCKET } from "@/lib/db/images";
import type { ShopProduct } from "@/lib/shopping/outfit-shop";
import { fetchImage, fetchProductImage } from "@/lib/shopping/product-image";
import { createClient } from "@/lib/supabase/server";

/**
 * Vorschaubilder gefundener Produkte: Fremde Bilder dürfen laut CSP nicht direkt geladen werden.
 * Deshalb lädt der Server das Produktbild (SSRF-geschützt), verkleinert es, entfernt Metadaten und legt es
 * privat unter <user>/shopping/thumb-<uuid>.jpg ab (Aufräum-Job löscht nach 8 Tagen).
 */
const prefix = (userId: string) => `${userId}/shopping/`;

export async function saveThumbs<T extends ShopProduct>(userId: string, products: T[]): Promise<(T & { thumbPath: string | null })[]> {
  const supabase = await createClient();
  return Promise.all(
    products.map(async (p) => {
      try {
        const raw = (p.image ? await fetchImage(p.image) : null) ?? (p.stock === "unknown" ? null : await fetchProductImage(p.url));
        if (!raw) return { ...p, thumbPath: null };
        const jpeg = await sharp(raw, { limitInputPixels: 40_000_000 })
          .flatten({ background: "#ffffff" })
          .resize({ width: 600, height: 750, fit: "inside", withoutEnlargement: true })
          .jpeg({ quality: 82, mozjpeg: true })
          .toBuffer();
        const path = `${prefix(userId)}thumb-${randomUUID()}.jpg`;
        const { error } = await supabase.storage.from(WARDROBE_BUCKET).upload(path, jpeg, { contentType: "image/jpeg", upsert: false });
        return { ...p, thumbPath: error ? null : path };
      } catch {
        return { ...p, thumbPath: null };
      }
    }),
  );
}

/** Signierte, kurzlebige URLs für die Anzeige. */
export async function signThumbs<T extends { thumbPath?: string | null }>(products: T[]): Promise<(T & { thumbUrl: string | null })[]> {
  const supabase = await createClient();
  const urls = await signImagePaths(supabase, products.map((p) => p.thumbPath ?? "").filter(Boolean));
  return products.map((p) => ({ ...p, thumbUrl: p.thumbPath ? (urls.get(p.thumbPath) ?? null) : null }));
}

/** Alte Vorschaubilder entfernen (nur eigener shopping-Ordner). */
export async function removeThumbs(userId: string, products: { thumbPath?: string | null }[] | undefined) {
  const own = (products ?? []).map((p) => p.thumbPath).filter((x): x is string => !!x && x.startsWith(prefix(userId)) && !x.includes(".."));
  if (!own.length) return;
  const supabase = await createClient();
  await supabase.storage.from(WARDROBE_BUCKET).remove(own);
}
