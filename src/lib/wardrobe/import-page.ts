import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ImageProcessingError } from "@/lib/images/process";
import { parseProductHtml, visibleTextExcerpt } from "@/lib/import/product-parser";
import { safeFetch } from "@/lib/security/safe-fetch";
import { buildImportResult, previewFor, type ImportResult } from "./import-service";
import { stageImage } from "./staging";

const MAX_IMAGES = 4;

export type PageImportOutcome =
  | { ok: true; result: ImportResult }
  | { ok: false; status: number; body: { error: string; code: string; suggestScreenshot: boolean } };

/**
 * Wertet das HTML einer Produktseite aus – egal ob vom Server abgerufen (Link-Import)
 * oder vom Browser des Nutzers übergeben (Lesezeichen). Der Inhalt ist in beiden Fällen
 * fremde Daten: Er wird nur geparst, Bilder werden ausschließlich über den SSRF-geschützten
 * Fetcher geladen, und gespeichert wird erst nach Bestätigung durch den Nutzer.
 */
export async function importProductPage(
  supabase: SupabaseClient,
  userId: string,
  html: string,
  pageUrl: string,
  logTag: string,
  /** Im Browser sichtbare Bilder – nur genutzt, wenn die Seite selbst keine Produktbilder angibt */
  imageHints: string[] = [],
  options: { productPhoto?: boolean } = {},
): Promise<PageImportOutcome> {
  const product = parseProductHtml(html, pageUrl);
  if (!product.images.length && imageHints.length && product.name) product.images = imageHints;
  // Nur ein Seitentitel (z. B. Kategorie- oder Fehlerseite nach Weiterleitung) ist kein Produkt
  const hasStructuredData = product.sources.some((s) => s !== "meta");
  if (!product.images.length && (!product.name || !hasStructuredData)) {
    return {
      ok: false,
      status: 422,
      body: {
        error: "Auf dieser Seite wurden keine Produktdaten gefunden. Öffne die Seite eines einzelnen Teils oder importiere einen Screenshot.",
        code: "no_product_data",
        suggestScreenshot: true,
      },
    };
  }

  const warnings: string[] = [];
  const downloads = await Promise.allSettled(
    product.images.slice(0, MAX_IMAGES).map((src) =>
      safeFetch(src, { accept: "image/avif,image/webp,image/jpeg,image/png,image/*", allowedContentTypes: ["image/"], maxBytes: 10_000_000 }).then((r) => ({ src, body: r.body })),
    ),
  );

  const staged = [];
  let analysisImage: Buffer | null = null;
  for (const d of downloads) {
    if (d.status !== "fulfilled") continue;
    try {
      const s = await stageImage(supabase, userId, d.value.body);
      staged.push({ ...(await previewFor(supabase, userId, s.stagingId, d.value.src, s.perceptualHash)), buffer: s.processed.original.data });
      analysisImage ??= d.value.body;
    } catch (err) {
      if (!(err instanceof ImageProcessingError)) console.error(`[${logTag}] Bild`, err);
    }
  }
  if (product.images.length && !staged.length) {
    warnings.push("Die Produktbilder konnten nicht übernommen werden. Du kannst eigene Fotos oder einen Screenshot hinzufügen.");
  }

  const result = await buildImportResult(supabase, userId, {
    staged,
    analysisImage,
    product,
    pageText: product.sources.includes("json-ld") ? null : visibleTextExcerpt(html),
    warnings,
    productPhoto: options.productPhoto,
  });
  return { ok: true, result };
}
