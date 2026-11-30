import { describe, expect, it } from "vitest";
import { hammingDistance } from "@/lib/images/hash";
import { scoreDuplicates, type DuplicateRpcRow } from "./duplicates";

const row = (o: Partial<DuplicateRpcRow>): DuplicateRpcRow => ({
  id: "a", name: "Jeans", brand: null, model: null, primary_color: null, name_similarity: 0,
  url_match: false, model_match: false, brand_match: false, color_match: false, ...o,
});

describe("hammingDistance", () => {
  it("zählt unterschiedliche Bits", () => {
    expect(hammingDistance("0000000000000000", "0000000000000000")).toBe(0);
    expect(hammingDistance("0000000000000000", "000000000000000f")).toBe(4);
    expect(hammingDistance("ffffffffffffffff", "0000000000000000")).toBe(64);
    expect(hammingDistance("kaputt", "0000000000000000")).toBe(64);
  });
});

describe("scoreDuplicates", () => {
  it("erkennt gleichen Produktlink sicher", () => {
    const r = scoreDuplicates([row({ url_match: true })], [], []);
    expect(r[0]).toMatchObject({ id: "a", score: 1, reasons: ["Gleicher Produktlink"] });
  });
  it("kombiniert Name, Marke und Farbe nachvollziehbar", () => {
    const r = scoreDuplicates([row({ name_similarity: 0.7, brand_match: true, color_match: true })], [], []);
    expect(r[0].score).toBeCloseTo(0.82);
    expect(r[0].reasons[0]).toBe("Ähnlicher Name, gleiche Marke, gleiche Farbe");
  });
  it("ignoriert schwache Ähnlichkeit", () => {
    expect(scoreDuplicates([row({ name_similarity: 0.5 })], [], [])).toEqual([]);
  });
  it("nutzt Bildähnlichkeit", () => {
    const r = scoreDuplicates([], [{ itemId: "b", hash: "ffff000000000000" }], ["ffff000000000003"]);
    expect(r[0]).toMatchObject({ id: "b", score: 0.9, reasons: ["Nahezu identisches Bild"] });
  });
  it("ignoriert nur ähnliche Bilder bei eindeutig verschiedener Farbe (Produktfotos auf Weiß)", () => {
    // Hamming-Abstand 8: „sehr ähnlich“, aber nicht nahezu identisch
    const similar = "ffff0000000000ff";
    expect(scoreDuplicates([], [{ itemId: "b", hash: "ffff000000000000", color: "Navy" }], [similar], "Anthrazit")).toEqual([]);
    expect(scoreDuplicates([], [{ itemId: "b", hash: "ffff000000000000", color: "Navy" }], [similar], "navy")[0]?.reasons).toEqual(["Sehr ähnliches Bild"]);
    expect(scoreDuplicates([], [{ itemId: "b", hash: "ffff000000000000", color: null }], [similar], "Anthrazit")).toHaveLength(1);
    // Nahezu identisch zählt unabhängig von der Farbe
    expect(scoreDuplicates([], [{ itemId: "b", hash: "ffff000000000000", color: "Navy" }], ["ffff000000000003"], "Rot")).toHaveLength(1);
  });
});
