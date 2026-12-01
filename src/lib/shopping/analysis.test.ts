import { describe, expect, it } from "vitest";
import { analyzeWardrobe, countOutfits, recommendAdditions, type AnalysisPiece } from "./analysis";

const p = (id: string, slot: AnalysisPiece["slot"], color: string | null, extra: Partial<AnalysisPiece> = {}): AnalysisPiece => ({
  id, name: id, slot, primary_color: color, categoryLabel: null, formality: 3, seasons: [], wear_count: 0, ...extra,
});

const small = [
  p("shirt", "top", "Weiß"),
  p("oxford", "top", "Hellblau"),
  p("chino", "bottom", "Beige"),
  p("loafer", "shoes", "Braun"),
];

describe("countOutfits", () => {
  it("zählt Oberteil × Hose × Schuhe, die zueinander passen", () => {
    expect(countOutfits(small).count).toBe(2);
  });
  it("filtert nach Jahreszeit (Teile ohne Jahreszeit zählen überall)", () => {
    const w = [...small, p("shorts", "bottom", "Navy", { seasons: ["summer"] })];
    expect(countOutfits(w, "winter").count).toBe(2);
    expect(countOutfits(w, "summer").count).toBe(4);
  });
});

describe("analyzeWardrobe", () => {
  it("erkennt Lücken, Farbanteile und Überschneidungen", () => {
    const w = [...small, p("chino2", "bottom", "Beige"), p("chino3", "bottom", "Beige"), p("x", "top", null)];
    const a = analyzeWardrobe(w);
    expect(a.total).toBe(7);
    expect(a.unknownColor).toBe(1);
    expect(a.neutralShare).toBeCloseTo(5 / 6);
    expect(a.overlaps[0]).toMatchObject({ color: "Beige", ids: ["chino", "chino2", "chino3"] });
    expect(a.gaps.map((g) => g.key)).toEqual(expect.arrayContaining(["slot:shoes", "slot:outerwear", "winter-outerwear"]));
    expect(a.gaps.find((g) => g.key === "slot:top")?.text).toContain("Nur 3 Oberteile");
  });
  it("leerer Schrank: keine Outfits, Grundbereiche als dringende Lücken", () => {
    const a = analyzeWardrobe([]);
    expect(a.outfitCount).toBe(0);
    expect(a.neutralShare).toBeNull();
    expect(a.gaps.filter((g) => g.severity === "high").map((g) => g.slot)).toEqual(["top", "bottom", "shoes"]);
  });
});

describe("recommendAdditions", () => {
  it("empfiehlt Teile mit gezählten neuen Outfits, höchstens zwei je Bereich", () => {
    const recs = recommendAdditions(small);
    expect(recs.length).toBeGreaterThan(0);
    expect(recs.every((r) => r.additional > 0 || r.key.startsWith("missing"))).toBe(true);
    const slots = recs.map((r) => r.slot);
    for (const s of new Set(slots)) expect(slots.filter((x) => x === s).length).toBeLessThanOrEqual(2);
    // Eine zweite Hose verdoppelt die Outfits mit beiden Oberteilen und den Loafern
    // Erst ein Vorschlag je Bereich
    expect(new Set(slots).size).toBeGreaterThanOrEqual(4);
    const outer = recs.find((r) => r.slot === "outerwear")!;
    expect(outer.kind).toBe("complements");
    expect(outer.rationale).toContain("vorhandenen Outfits");
    const bottom = recs.find((r) => r.slot === "bottom")!;
    expect(bottom.additional).toBe(2);
    expect(bottom.examples[0]).toHaveLength(2);
  });
  it("blendet verworfene Empfehlungen aus und nennt fehlende Grundbereiche", () => {
    const noShoes = small.filter((x) => x.slot !== "shoes");
    const recs = recommendAdditions(noShoes);
    expect(recs.some((r) => r.slot === "shoes")).toBe(true);
    const first = recs[0];
    expect(recommendAdditions(noShoes, { dismissed: new Set([first.key]) }).some((r) => r.key === first.key)).toBe(false);
  });
});

describe("Persönliches Profil in Analyse und Empfehlungen", () => {
  it("erkennt Lücken für den Arbeitsalltag", () => {
    const a = analyzeWardrobe(small, { workFormality: 4, workLabel: "Business" });
    const gap = a.gaps.find((g) => g.key === "work");
    expect(gap?.text).toContain("Business");
    expect(analyzeWardrobe(small, { workFormality: 3 }).gaps.some((g) => g.key === "work")).toBe(false);
    expect(analyzeWardrobe(small).gaps.some((g) => g.key === "work")).toBe(false);
  });

  it("schließt unbeliebte Farben aus und bevorzugt Lieblingsfarben", () => {
    const recs = recommendAdditions(small, { limit: 10, profile: { dislikedColors: ["navy"], preferredColors: ["Bordeaux"] } });
    expect(recs.some((r) => r.color.toLowerCase() === "navy")).toBe(false);
    const liked = recs.find((r) => r.color === "Bordeaux");
    expect(liked?.rationale).toContain("Lieblingsfarben");
  });

  it("prüft das Niveau des Arbeitsalltags mit", () => {
    const recs = recommendAdditions(small, { limit: 10, profile: { workFormality: 4, workLabel: "Business" } });
    expect(recs.some((r) => r.formality === 4 && r.rationale.includes("Arbeitsalltag"))).toBe(true);
  });
});
