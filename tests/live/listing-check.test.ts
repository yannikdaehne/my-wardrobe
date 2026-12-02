/**
 * Live-Test: Produkte aus Kategorieseiten holen und einzeln prüfen (Netzwerk, ohne KI und Datenbank):
 *   LIVE=1 LISTING_URLS="https://…,https://…" LISTING_WORDS="Wachsjacke" npx vitest run tests/live/listing-check.test.ts
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { verifyProduct, productsFromListings } = await import("@/lib/shopping/verify-products");
const { pieceKeywords } = await import("@/lib/shopping/product-page");

const URLS = (process.env.LISTING_URLS ?? "https://www.bergzeit.de/herren/bekleidung/jacken/").split(",").map((u) => u.trim());
const WORDS = process.env.LISTING_WORDS ?? "Jacke";

describe.skipIf(!process.env.LIVE)("Kategorieseiten", () => {
  it.each(URLS)("%s", async (url) => {
    const check = await verifyProduct(url, null);
    console.log(`${check.status} | ${check.listingUrls?.length ?? 0} Produktlinks | ${url}`);
    const found = await productsFromListings([{ url, check }], null, pieceKeywords(WORDS), { perListing: 4, max: 4 });
    for (const p of found) console.log(`  ${String(p.stock).padEnd(15)} ${String(p.gender ?? "-").padEnd(6)} ${p.price ?? "–"} € | ${p.name.slice(0, 60)} | ${p.url.slice(0, 80)}`);
    expect(check.status).toBe("not_product");
  }, 60_000);
});
