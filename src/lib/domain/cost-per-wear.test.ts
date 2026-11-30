import { describe, expect, it } from "vitest";
import { costPerWear, sumKnownPrices } from "./cost-per-wear";

describe("costPerWear", () => {
  it("berechnet Preis / Nutzungen", () => {
    expect(costPerWear(120, 8)).toBe(15);
    expect(costPerWear(99.99, 3)).toBe(33.33);
  });
  it("liefert null bei unbekanntem Preis", () => {
    expect(costPerWear(null, 5)).toBeNull();
    expect(costPerWear(undefined, 5)).toBeNull();
  });
  it("liefert null ohne Nutzungen statt 0 oder Unendlich", () => {
    expect(costPerWear(100, 0)).toBeNull();
    expect(costPerWear(100, null)).toBeNull();
  });
  it("akzeptiert geschenkte Teile (Preis 0)", () => {
    expect(costPerWear(0, 4)).toBe(0);
  });
});

describe("sumKnownPrices", () => {
  it("ignoriert unbekannte Preise und zählt sie separat", () => {
    expect(sumKnownPrices([10, null, 20.5, undefined])).toEqual({ total: 30.5, known: 2, unknown: 2 });
  });
});
