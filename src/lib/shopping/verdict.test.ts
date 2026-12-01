import { describe, expect, it } from "vitest";
import { dataQuality, topGaps } from "./analysis";
import { purchaseVerdict } from "./compatibility";

describe("Kauf-Urteil", () => {
  it("Kaufen, Überlegen, Eher nicht", () => {
    expect(purchaseVerdict({ score: 80, combinations: 12, similarIds: [] }).verdict).toBe("buy");
    expect(purchaseVerdict({ score: 45, combinations: 3, similarIds: ["a"] }).verdict).toBe("consider");
    expect(purchaseVerdict({ score: 60, combinations: 9, similarIds: ["a", "b"] }).verdict).toBe("skip");
    expect(purchaseVerdict({ score: null, combinations: null, similarIds: [] }).verdict).toBe("unknown");
  });
  it("Budget nur, wenn Preis und Budget bekannt sind", () => {
    const over = purchaseVerdict({ score: 80, combinations: 12, similarIds: [] }, { price: 150, budgetLeft: 60 });
    expect(over.verdict).toBe("consider");
    expect(over.reasons.join(" ")).toContain("übersteigt");
    expect(purchaseVerdict({ score: 80, combinations: 12, similarIds: [] }, { price: null, budgetLeft: 60 }).reasons).toHaveLength(2);
  });
});

describe("Schrank-Check", () => {
  it("fasst Hinweise zusammen und begrenzt auf drei", () => {
    const g = topGaps([
      { key: "slot:outerwear", slot: "outerwear", severity: "medium", text: "a" },
      { key: "winter-outerwear", slot: "outerwear", severity: "medium", text: "b" },
      { key: "work", slot: null, severity: "medium", text: "c" },
      { key: "slot:top", slot: "top", severity: "low", text: "d" },
      { key: "season:summer", slot: null, severity: "medium", text: "e" },
      { key: "season:spring", slot: null, severity: "medium", text: "f" },
    ]);
    expect(g.map((x) => x.key)).toEqual(["slot:outerwear", "work", "season:summer"]);
  });
  it("zählt fehlende Angaben", () => {
    expect(dataQuality([{ primary_color: null, formality: null, seasons: [] }, { primary_color: "Navy", formality: 3, seasons: ["winter"] }])).toEqual({ total: 2, noColor: 1, noFormality: 1, noSeason: 1 });
  });
});
