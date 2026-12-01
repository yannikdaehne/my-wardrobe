import "server-only";
import { SafeFetchError, safeFetch } from "@/lib/security/safe-fetch";
import { looksLikeListingUrl } from "./product-page";
import { checkStock, pathChanged, shopifyJsonUrl, shopifyStock, type StockCheck } from "./stock";

const CONCURRENCY = 6;

/**
 * Ruft eine gefundene Produktseite ab (SSRF-geschützt) und prüft Erreichbarkeit,
 * Lieferbarkeit und – falls bekannt – die gewünschte Größe. Der Seiteninhalt ist fremd
 * und wird nur ausgewertet, nicht gespeichert.
 */
export async function verifyProduct(url: string, wantedSize: string | null): Promise<StockCheck> {
  const none = (status: StockCheck["status"]): StockCheck => ({ status, sizesInStock: [], wantedSize, image: null });
  // Such- und Kategorieseiten gar nicht erst abrufen
  if (looksLikeListingUrl(url)) return none("not_product");
  try {
    const page = await safeFetch(url, {
      accept: "text/html,application/xhtml+xml",
      allowedContentTypes: ["text/html", "application/xhtml+xml"],
      maxBytes: 4_000_000,
      timeoutMs: 9_000,
    });
    const html = page.body.toString("utf8");
    if (page.url !== url && looksLikeListingUrl(page.url)) return none("not_product");
    const result = checkStock(html, { wantedSize, pathChanged: pathChanged(url, page.url), url: page.url });
    // Shopify-Shops: Lieferbarkeit je Größe aus dem öffentlichen Produkt-JSON
    const jsonUrl = shopifyJsonUrl(page.url);
    if (jsonUrl && (result.status === "available" || result.status === "unknown") && /shopify/i.test(html.slice(0, 400_000))) {
      const shop = await shopifyLookup(jsonUrl, wantedSize);
      if (shop) return { ...result, ...shop };
    }
    return result;
  } catch (err) {
    if (err instanceof SafeFetchError && err.code === "not_found") return none("gone");
    // Bot-Schutz, Zeitüberschreitung, Netzwerk: nicht prüfbar (nicht als „nicht verfügbar“ werten)
    return none("unknown");
  }
}

/** Prüft viele Links mit begrenzter Parallelität; Reihenfolge bleibt erhalten. */
export async function verifyAll(jobs: { url: string; wantedSize: string | null }[]): Promise<StockCheck[]> {
  const out: StockCheck[] = new Array(jobs.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, jobs.length) }, async () => {
      while (next < jobs.length) {
        const i = next++;
        out[i] = await verifyProduct(jobs[i].url, jobs[i].wantedSize);
      }
    }),
  );
  return out;
}

async function shopifyLookup(jsonUrl: string, wantedSize: string | null) {
  try {
    const r = await safeFetch(jsonUrl, { accept: "application/json", allowedContentTypes: ["application/json", "text/javascript", "application/javascript"], maxBytes: 2_000_000, timeoutMs: 8_000 });
    return shopifyStock(JSON.parse(r.body.toString("utf8")), wantedSize);
  } catch {
    return null;
  }
}
