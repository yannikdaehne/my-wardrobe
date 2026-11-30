import { describe, expect, it } from "vitest";
import { matchSearchUrl, sanitizeProducts, type ReportedProduct } from "./product-search";

const seen = ["https://www.zalando.de/chino-navy-123.html", "https://shop.example/p/hose/", "javascript:alert(1)"];
const p = (url: string, extra: Partial<ReportedProduct> = {}): ReportedProduct => ({ name: "Chino", brand: "X", url, retailer: "zalando.de", price: 59.95, currency: "EUR", reason: "passt", ...extra });

describe("matchSearchUrl", () => {
  it("akzeptiert nur Links aus den Suchergebnissen (www und Schrägstrich egal)", () => {
    expect(matchSearchUrl("https://zalando.de/chino-navy-123.html", seen)).toBe("https://www.zalando.de/chino-navy-123.html");
    expect(matchSearchUrl("https://shop.example/p/hose", seen)).toBe("https://shop.example/p/hose/");
    expect(matchSearchUrl("https://www.zalando.de/erfunden-999.html", seen)).toBeNull();
    expect(matchSearchUrl("javascript:alert(1)", seen)).toBeNull();
    expect(matchSearchUrl("kaputt", seen)).toBeNull();
  });
});

describe("sanitizeProducts", () => {
  const resolve = (u: string) => matchSearchUrl(u, seen);
  it("verwirft erfundene Links und Dubletten, übernimmt die URL aus dem Suchergebnis", () => {
    const r = sanitizeProducts([p("https://zalando.de/chino-navy-123.html"), p("https://www.zalando.de/chino-navy-123.html/"), p("https://fake.example/x")], resolve);
    expect(r.discarded).toBe(1);
    expect(r.products).toHaveLength(1);
    expect(r.products[0]).toMatchObject({ url: "https://www.zalando.de/chino-navy-123.html", host: "zalando.de", price: 59.95, currency: "EUR" });
  });
  it("lässt unplausible Preise weg und erfindet keine Währung ohne Preis", () => {
    const r = sanitizeProducts([p("https://shop.example/p/hose", { price: -3, currency: "€", name: "  Hose\nNavy " })], resolve);
    expect(r.products[0]).toMatchObject({ price: null, currency: null, name: "Hose Navy" });
  });
});
