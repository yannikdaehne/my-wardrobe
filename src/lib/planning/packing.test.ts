import { describe, expect, it } from "vitest";
import { countPackedOutfits, packingQuantities, planPacking, type PackPiece, type TripInput } from "./packing";

const trip = (extra: Partial<TripInput> = {}): TripInput => ({
  days: 5, tempMin: 8, tempMax: 15, seasons: ["autumn"], laundry: false, carryOnOnly: false, formalOccasion: false, activities: [], wet: false, ...extra,
});
const piece = (id: string, slot: PackPiece["slot"], color: string, extra: Partial<PackPiece> = {}): PackPiece => ({
  id, name: id, slot, categoryLabel: null, primary_color: color, formality: 3, seasons: [], temp_min_c: null, temp_max_c: null, status: "available", is_favorite: false, wear_count: 0, ...extra,
});

describe("packingQuantities", () => {
  it("rechnet Mengen aus Dauer und Wetter", () => {
    const q = packingQuantities(trip());
    expect(q).toMatchObject({ underwear: 6, socks: 6, top: 4, bottom: 2, shoes: 2, mid_layer: 2, outerwear: 1, belt: 1 });
  });
  it("Wäsche und Handgepäck verkleinern die Liste", () => {
    const q = packingQuantities(trip({ days: 14, laundry: true, carryOnOnly: true }));
    expect(q.underwear).toBe(6);
    expect(q.top).toBe(5);
    expect(q.bottom).toBe(2);
    expect(q.shoes).toBe(1);
  });
  it("Sommer ohne Regen: keine Jacke, kein Strick", () => {
    const q = packingQuantities(trip({ tempMin: 20, tempMax: 30, seasons: ["summer"] }));
    expect(q.outerwear).toBeUndefined();
    expect(q.mid_layer).toBeUndefined();
  });
});

describe("planPacking", () => {
  const wardrobe = [
    piece("navy-chino", "bottom", "Navy"),
    piece("red-pants", "bottom", "Rot"),
    piece("shorts", "bottom", "Beige", { temp_min_c: 20 }),
    piece("white-shirt", "top", "Weiß", { is_favorite: true }),
    piece("blue-shirt", "top", "Hellblau"),
    piece("green-shirt", "top", "Grün"),
    piece("grey-knit", "mid_layer", "Grau"),
    piece("loafer", "shoes", "Braun"),
    piece("coat", "outerwear", "Camel", { temp_max_c: 12 }),
    piece("dirty", "top", "Weiß", { status: "laundry" }),
  ];
  it("wählt wetter- und kombinationsgerecht, meldet Fehlendes ehrlich", () => {
    const plan = planPacking(trip({ days: 3 }), wardrobe);
    const ids = plan.items.map((i) => i.id);
    expect(ids).not.toContain("shorts"); // zu kalt
    expect(ids).not.toContain("dirty"); // in der Wäsche
    expect(ids).toContain("navy-chino");
    expect(ids).toContain("coat");
    expect(plan.missing.find((m) => m.slot === "shoes")).toBeUndefined();
    expect(plan.outfits).toBeGreaterThan(0);
    expect(plan.custom.map((c) => c.label)).toEqual(["Unterwäsche", "Socken"]);
  });
  it("bei bekanntem Wetter entscheidet die Temperatur, nicht die Jahreszeit", () => {
    const w = [...wardrobe, piece("summer-chino", "bottom", "Beige", { seasons: ["summer"], temp_min_c: 8, temp_max_c: 25 })];
    const ids = planPacking(trip({ days: 6, seasons: ["winter"] }), w).items.map((i) => i.id);
    expect(ids).toContain("summer-chino");
    const noWeather = planPacking(trip({ days: 6, seasons: ["winter"], tempMin: null, tempMax: null }), w).items.map((i) => i.id);
    expect(noWeather).not.toContain("summer-chino");
  });

  it("nennt fehlende Bereiche statt Teile zu erfinden", () => {
    const plan = planPacking(trip({ days: 3 }), wardrobe.filter((p) => p.slot !== "shoes"));
    expect(plan.missing).toContainEqual({ slot: "shoes", needed: 1, found: 0 });
  });
  it("ergänzt Hinweise für Aktivitäten", () => {
    const plan = planPacking(trip({ activities: ["Strand", "Wandern"], wet: true }), wardrobe);
    expect(plan.custom.map((c) => c.label)).toEqual(expect.arrayContaining(["Badehose", "Wanderschuhe und Funktionskleidung", "Regenschirm"]));
  });
});

describe("countPackedOutfits", () => {
  it("zählt passende Kombinationen", () => {
    expect(countPackedOutfits([piece("a", "top", "Weiß"), piece("b", "top", "Grün"), piece("c", "bottom", "Navy"), piece("d", "shoes", "Braun")])).toBe(2);
  });
});
