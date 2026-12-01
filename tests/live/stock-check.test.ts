/**
 * Live-Test der Verfügbarkeitsprüfung gegen echte Produktseiten (Netzwerk, ohne KI und Datenbank):
 *   LIVE=1 STOCK_URLS="https://…|52,https://…|M" npx vitest run tests/live/stock-check.test.ts
 * Je Eintrag „URL|Größe“ (Größe optional). Gibt das Ergebnis aus; Shops ändern Seiten und Bestände,
 * deshalb wird nur geprüft, dass ein gültiges Ergebnis herauskommt.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { verifyProduct } = await import("@/lib/shopping/verify-products");

const ENTRIES = (process.env.STOCK_URLS ?? "https://www.bergzeit.de/p/mazine-herren-chino-hose/1158440/|32/32")
  .split(",")
  .map((e) => {
    const [url, size] = e.split("|");
    return { url: url.trim(), size: size?.trim() || null };
  });

describe.each(ENTRIES)("Verfügbarkeit $url", ({ url, size }) => {
  it("liefert ein Prüfergebnis", async () => {
    const r = await verifyProduct(url, size);
    console.log(`${r.status.padEnd(17)} ${String(r.gender ?? "-").padEnd(6)} Größe ${size ?? "-"} | lieferbar: ${r.sizesInStock.slice(0, 8).join(", ") || "–"} | Preis ${r.price ?? "–"} ${r.currency ?? ""} | ${r.name?.slice(0, 50) ?? "–"} | ${url.slice(0, 90)}`);
    expect(["size_available", "available", "size_unavailable", "sold_out", "not_product", "gone", "unknown"]).toContain(r.status);
  }, 20_000);
});
