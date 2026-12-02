import "server-only";
import { SafeFetchError, safeFetch } from "@/lib/security/safe-fetch";
import type { ShopProduct } from "./outfit-shop";
import { genderOfText, listingProductUrls, looksLikeListingUrl, nameMatchesPiece, nameScore } from "./product-page";
import { checkStock, pathChanged, shopifyJsonUrl, shopifyStock, type StockCheck } from "./stock";

const CONCURRENCY = 6;

/**
 * Ruft eine gefundene Produktseite ab (SSRF-geschützt) und prüft Erreichbarkeit,
 * Lieferbarkeit und – falls bekannt – die gewünschte Größe. Der Seiteninhalt ist fremd
 * und wird nur ausgewertet, nicht gespeichert.
 */
export async function verifyProduct(url: string, wantedSize: string | null): Promise<StockCheck> {
  const none = (status: StockCheck["status"]): StockCheck => ({ status, sizesInStock: [], wantedSize, image: null });
  try {
    const page = await safeFetch(url, {
      accept: "text/html,application/xhtml+xml",
      allowedContentTypes: ["text/html", "application/xhtml+xml"],
      maxBytes: 4_000_000,
      timeoutMs: 9_000,
    });
    const html = page.body.toString("utf8");
    // Such- und Kategorieseiten: keine Produktseite – aber ihre Produktlinks können einzeln geprüft werden
    if (looksLikeListingUrl(url) || (page.url !== url && looksLikeListingUrl(page.url))) {
      return { ...none("not_product"), listingUrls: listingProductUrls(html, page.url) };
    }
    const result = checkStock(html, { wantedSize, pathChanged: pathChanged(url, page.url), url: page.url });
    if (result.status === "not_product") return { ...result, listingUrls: listingProductUrls(html, page.url) };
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

/**
 * Kategorieseiten statt Produkten: Aus den Produktlinks solcher Seiten werden je Seite bis zu `perListing`
 * Produkte geprüft (insgesamt höchstens `max`). Nur Produkte, deren Name zum gesuchten Teil passt.
 */
export async function expandListings(
  listings: { urls: string[]; wantedSize: string | null }[],
  keywords: { words: string[]; bases: string[] },
  exclude: Set<string>,
  opts: { perListing?: number; max?: number } = {},
): Promise<{ url: string; check: StockCheck }[]> {
  const perListing = opts.perListing ?? 4;
  const jobs: { url: string; wantedSize: string | null }[] = [];
  for (const l of listings) {
    for (const u of l.urls.filter((x) => !exclude.has(x)).slice(0, perListing)) {
      if (jobs.length >= (opts.max ?? 8)) break;
      if (!jobs.some((j) => j.url === u)) jobs.push({ url: u, wantedSize: l.wantedSize });
    }
  }
  if (!jobs.length) return [];
  const checks = await verifyAll(jobs);
  // Genauer passende Namen zuerst (z. B. „Wachsjacke“ vor einer beliebigen Jacke)
  return jobs
    .map((j, i) => ({ url: j.url, check: checks[i] }))
    .filter((x) => x.check.listingUrls === undefined && nameMatchesPiece(x.check.name, keywords))
    .sort((a, b) => nameScore(b.check.name, keywords) - nameScore(a.check.name, keywords));
}

/**
 * Zusätzliche, bereits geprüfte Kandidaten aus Kategorieseiten unter den Suchtreffern – als fertige ShopProducts.
 * Name, Preis, Bild und Abteilung stammen von der Produktseite.
 */
export async function productsFromListings(
  checked: { url: string; check: StockCheck }[],
  wantedSize: string | null,
  keywords: { words: string[]; bases: string[] },
  opts: { perListing?: number; max?: number } = {},
): Promise<ShopProduct[]> {
  const listings = checked.filter((c) => c.check.listingUrls?.length).map((c) => ({ urls: c.check.listingUrls!, wantedSize }));
  if (!listings.length) return [];
  const found = await expandListings(listings, keywords, new Set(checked.map((c) => c.url)), opts);
  return found.map(({ url, check }) => {
    const host = new URL(url).hostname.replace(/^www\./, "");
    return {
      name: check.name ?? "Produkt",
      brand: null,
      url,
      retailer: host,
      host,
      price: check.price ?? null,
      currency: check.price != null ? (check.currency ?? "EUR") : null,
      reason: `Aus der passenden Kategorie bei ${host}.`,
      stock: check.status,
      wantedSize,
      image: check.image,
      gender: check.gender ?? genderOfText(check.name),
    };
  });
}
