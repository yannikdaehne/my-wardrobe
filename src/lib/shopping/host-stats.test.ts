import { describe, expect, it } from "vitest";
import { addChecks, hasTrendName, hostHints, hostOf, isTrendShop, shopHintBlock } from "./host-stats";

describe("Prüfbare Shops", () => {
  it("zählt Prüfungen je Shop (ohne www), Seite weg zählt nicht", () => {
    const s = addChecks({}, [
      { url: "https://www.zalando.de/a", status: "size_available" },
      { url: "https://zalando.de/b", status: "sold_out" },
      { url: "https://shop-x.de/a", status: "unknown" },
      { url: "https://shop-y.de/a", status: "gone" },
    ], new Date("2026-12-01T10:00:00Z"));
    expect(s["zalando.de"]).toMatchObject({ ok: 2, blocked: 0 });
    expect(s["shop-x.de"]).toMatchObject({ ok: 0, blocked: 1 });
    expect(s["shop-y.de"]).toBeUndefined();
    expect(hostOf("kaputt")).toBeNull();
  });

  it("Hinweise: eigene Prüfungen überstimmen die Startwerte", () => {
    const h = hostHints({ "zalando.de": { ok: 3, blocked: 0, at: "x" }, "asos.com": { ok: 2, blocked: 1, at: "x" }, "lyst.com": { ok: 0, blocked: 2, at: "x" } });
    expect(h.prefer).toContain("zalando.de");
    expect(h.prefer).toContain("asos.com");
    expect(h.avoid).toContain("lyst.com");
    expect(h.avoid).toContain("clarks.com");
    expect(h.prefer).not.toContain("lyst.com");
  });

  it("erkennt Trend-Schlagwörter in Shop und Produktname", () => {
    expect(isTrendShop("https://www.wearoldmoney.com/products/x")).toBe(true);
    expect(isTrendShop("https://quiet-luxury-store.de/p")).toBe(true);
    expect(isTrendShop("https://www.zalando.de/p")).toBe(false);
    expect(hasTrendName("Old Money Klassische Loafers")).toBe(true);
    expect(hasTrendName("Wildleder-Loafer braun")).toBe(false);
  });

  it("Prompt-Abschnitt nur mit Inhalt", () => {
    expect(shopHintBlock({ prefer: [], avoid: [] })).toBe("");
    expect(shopHintBlock({ prefer: ["a.de"], avoid: ["b.de"] })).toMatch(/Bevorzugen.*a\.de[\s\S]*Meiden.*b\.de/);
  });
});
