/**
 * Live-Test gegen echte Shopseiten (Netzwerk erforderlich): `npm run test:live`.
 * Prüft Abruf (SSRF-geschützt), Extraktion und Bilddownload ohne KI und ohne Datenbank.
 * Shops ändern ihre Seiten – ein Fehlschlag hier ist kein Fehler der Anwendung an sich,
 * sondern ein Hinweis, die Extraktion zu überprüfen.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { safeFetch, SafeFetchError } = await import("@/lib/security/safe-fetch");
const { parseProductHtml } = await import("@/lib/import/product-parser");
const { processImage } = await import("@/lib/images/process");

const URLS = (
  process.env.LIVE_URLS ??
  "https://www.bergzeit.de/p/mazine-herren-chino-hose/1158440/,https://www.walbusch.de/milano-rundhalspullover-mit-baumw-/p/23-5915?choiceColorCode=dunkelbraun"
).split(",");

describe.each(URLS)("Produktimport %s", (url) => {
  it("liest Produktdaten und lädt ein Bild", async () => {
    let page;
    try {
      page = await safeFetch(url, { accept: "text/html", allowedContentTypes: ["text/html"], maxBytes: 4_000_000, timeoutMs: 20_000 });
    } catch (e) {
      if (e instanceof SafeFetchError && e.code === "blocked_by_site") {
        console.warn(`[live] ${url}: Shop blockiert automatischen Abruf (${e.status}) – erwartetes Verhalten, Nutzer erhält Screenshot-Hinweis.`);
        return;
      }
      throw e;
    }
    const p = parseProductHtml(page.body.toString("utf8"), page.url);
    console.log(`[live] ${url}\n  Quellen: ${p.sources.join(", ")}\n  Name: ${p.name}\n  Marke: ${p.brand}\n  Farbe: ${p.color}\n  Material: ${p.material}\n  Preis: ${p.price} ${p.currency}\n  Bilder: ${p.images.length}`);
    expect(p.name).toBeTruthy();
    expect(p.images.length).toBeGreaterThan(0);
    const img = await safeFetch(p.images[0], { accept: "image/*", allowedContentTypes: ["image/"], maxBytes: 10_000_000, timeoutMs: 20_000 });
    const processed = await processImage(img.body);
    console.log(`  Bild: ${processed.original.width}x${processed.original.height}, Hash ${processed.perceptualHash}`);
    expect(processed.perceptualHash).toMatch(/^[0-9a-f]{16}$/);
  }, 60_000);
});
