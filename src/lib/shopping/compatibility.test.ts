import { describe, expect, it } from "vitest";
import { assessCompatibility, colorsMatch, countCombinations, scoreLabel, type WardrobePiece } from "./compatibility";

const p = (id: string, slot: WardrobePiece["slot"], color: string | null, extra: Partial<WardrobePiece> = {}): WardrobePiece => ({
  id, slot, primary_color: color, categoryLabel: null, formality: 3, seasons: [], ...extra,
});

const wardrobe = [
  p("shirt-white", "top", "Weiß", { categoryLabel: "Oberteile › Hemden" }),
  p("shirt-blue", "top", "Hellblau", { categoryLabel: "Oberteile › Hemden" }),
  p("chino", "bottom", "Beige"),
  p("jeans", "bottom", "Blau"),
  p("loafer", "shoes", "Braun"),
  p("sneaker-red", "shoes", "Rot"),
];

describe("colorsMatch", () => {
  it("Neutrale passen zu allem, bunte nur in ihrer Familie", () => {
    expect(colorsMatch("Navy", "Rot")).toBe(true);
    expect(colorsMatch("Rot", "Grün")).toBe(false);
    expect(colorsMatch("Blau", "Hellblau")).toBe(true);
    expect(colorsMatch(null, "Rot")).toBe(true);
    expect(colorsMatch("Mehrfarbig", "Mehrfarbig")).toBe(false);
  });
});

describe("countCombinations", () => {
  it("zählt Hose × Schuhe für ein neues Oberteil (nur zueinander passende)", () => {
    const r = countCombinations({ slot: "top", primary_color: "Navy", categoryLabel: null, formality: 3, seasons: [] }, wardrobe);
    // chino+loafer, chino+sneaker-red, jeans+loafer; jeans(Blau)+Rot passt nicht
    expect(r.count).toBe(3);
    expect(r.examples[0]).toEqual(["chino", "loafer"]);
  });
  it("berücksichtigt Formalität", () => {
    const formal = { slot: "top" as const, primary_color: "Weiß", categoryLabel: null, formality: 5, seasons: [] };
    expect(countCombinations(formal, wardrobe).count).toBe(0);
  });
});

describe("assessCompatibility", () => {
  it("bewertet nachvollziehbar und erkennt Dopplungen", () => {
    const r = assessCompatibility({ slot: "top", primary_color: "Weiß", categoryLabel: "Oberteile › Hemden", formality: 3, seasons: [] }, wardrobe);
    expect(r.combinations).toBe(3);
    expect(r.similarIds).toEqual(["shirt-white"]);
    expect(r.parts.find((x) => x.label === "Keine Dopplung")?.points).toBe(20);
    expect(r.score).toBe(r.parts.reduce((s, x) => s + x.points, 0));
    expect(r.matchingIds).toEqual(expect.arrayContaining(["chino", "jeans", "loafer", "sneaker-red"]));
  });
  it("erkennt eine Lücke", () => {
    const r = assessCompatibility({ slot: "outerwear", primary_color: "Navy", categoryLabel: null, formality: 3, seasons: [] }, wardrobe);
    expect(r.reasons.some((x) => x.includes("Lücke"))).toBe(true);
    expect(r.parts[1].points).toBe(35);
  });
  it("bewertet ohne Kategorie nicht und erfindet nichts", () => {
    const r = assessCompatibility({ slot: "other", primary_color: null, categoryLabel: null, formality: null, seasons: [] }, wardrobe);
    expect(r.score).toBeNull();
    expect(r.combinations).toBeNull();
    expect(r.unknown).toContain("Kategorie");
    expect(scoreLabel(r.score)).toBe("Nicht bewertbar");
  });
  it("leerer Schrank: keine Outfits, aber keine Dopplung", () => {
    const r = assessCompatibility({ slot: "bottom", primary_color: "Grau", categoryLabel: null, formality: 3, seasons: ["winter"] }, []);
    expect(r.combinations).toBe(0);
    expect(r.score).toBe(35);
  });
});
