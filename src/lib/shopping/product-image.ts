import "server-only";
import { parseProductHtml } from "@/lib/import/product-parser";
import { safeFetch } from "@/lib/security/safe-fetch";

/**
 * Lädt das Hauptbild einer Produktseite (nur über den SSRF-geschützten Fetcher).
 * Die Seite ist fremder Inhalt: Sie wird nur geparst, das Bild dient ausschließlich als
 * Vorlage für das Model-Bild und wird nicht gespeichert. Scheitert etwas, gilt: kein Bild.
 */
export async function fetchProductImage(url: string): Promise<Buffer | null> {
  try {
    const page = await safeFetch(url, {
      accept: "text/html,application/xhtml+xml",
      allowedContentTypes: ["text/html", "application/xhtml+xml"],
      maxBytes: 3_000_000,
      timeoutMs: 8_000,
    });
    const product = parseProductHtml(page.body.toString("utf8"), page.url);
    for (const src of product.images.slice(0, 2)) {
      try {
        const img = await safeFetch(src, { accept: "image/avif,image/webp,image/jpeg,image/png,image/*", allowedContentTypes: ["image/"], maxBytes: 10_000_000, timeoutMs: 8_000 });
        return img.body;
      } catch {
        /* nächstes Bild versuchen */
      }
    }
  } catch {
    /* Seite nicht abrufbar (z. B. Bot-Schutz) */
  }
  return null;
}

/** Lädt ein bekanntes Produktbild direkt (SSRF-geschützt); null bei Fehler. */
export async function fetchImage(src: string): Promise<Buffer | null> {
  try {
    const img = await safeFetch(src, { accept: "image/avif,image/webp,image/jpeg,image/png,image/*", allowedContentTypes: ["image/"], maxBytes: 10_000_000, timeoutMs: 8_000 });
    return img.body;
  } catch {
    return null;
  }
}
