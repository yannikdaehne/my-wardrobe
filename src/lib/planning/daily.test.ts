import { describe, expect, it } from "vitest";
import { outfitTempRange, planDays, scoreOutfit, suggestForDay, type DayContext, type PlanItem, type PlanOutfit } from "./daily";

const item = (id: string, slot: PlanItem["slot"], extra: Partial<PlanItem> = {}): PlanItem => ({ id, slot, status: "available", temp_min_c: null, temp_max_c: null, seasons: [], ...extra });
const items = new Map(
  [
    item("tee", "top", { temp_min_c: 18, temp_max_c: 35, seasons: ["summer"] }),
    item("shirt", "top", { temp_min_c: 8, temp_max_c: 26 }),
    item("knit", "mid_layer", { temp_min_c: -5, temp_max_c: 15, seasons: ["autumn", "winter"] }),
    item("chino", "bottom"),
    item("shorts", "bottom", { temp_min_c: 20, temp_max_c: 40 }),
    item("loafer", "shoes"),
    item("coat", "outerwear", { temp_min_c: -15, temp_max_c: 12, seasons: ["winter"] }),
    item("dirty", "top", { status: "laundry" }),
  ].map((i) => [i.id, i]),
);
const outfit = (id: string, itemIds: string[], extra: Partial<PlanOutfit> = {}): PlanOutfit => ({
  id, name: id, itemIds, seasons: [], temp_min_c: null, temp_max_c: null, is_favorite: false, rating: null, last_worn_on: null, wear_count: 0, occasions: [], ...extra,
});
const summer = outfit("summer", ["tee", "shorts", "loafer"]);
const office = outfit("office", ["shirt", "chino", "loafer"]);
const winter = outfit("winter", ["shirt", "knit", "chino", "loafer", "coat"]);
const laundry = outfit("laundry", ["dirty", "chino", "loafer"]);
const all = [summer, office, winter, laundry];

const day = (date: string, temperature: number | null, extra: Partial<DayContext> = {}): DayContext => ({ date, temperature, wet: false, season: "winter", ...extra });

describe("outfitTempRange", () => {
  it("Kälte: das wärmste Teil am Oberkörper zählt (Lagen), Wärme: Schnittmenge", () => {
    expect(outfitTempRange(winter, items)).toEqual({ min: -15, max: 12 });
    expect(outfitTempRange(office, items)).toEqual({ min: 8, max: 26 });
  });
  it("Sommerteile an Beinen und Füßen begrenzen trotzdem", () => {
    expect(outfitTempRange(summer, items)).toEqual({ min: 20, max: 35 });
    expect(outfitTempRange(outfit("x", ["coat", "shorts"]), items).min).toBe(20);
  });
  it("Strickpullover 5–16 °C unter einem Mantel passt bei −1 °C", () => {
    const m = new Map(items);
    m.set("zip", item("zip", "mid_layer", { temp_min_c: 5, temp_max_c: 16 }));
    m.set("sneaker", item("sneaker", "shoes", { temp_min_c: 5, temp_max_c: 25 }));
    m.set("parka", item("parka", "outerwear", { temp_min_c: -10, temp_max_c: 10 }));
    const withCoat = outfit("a", ["shirt", "zip", "chino", "sneaker", "parka"]);
    expect(scoreOutfit(withCoat, m, day("2026-12-01", -1))).not.toBeNull();
    // Ohne Mantel: streng ausgeschlossen, aber als Rückfall mit Hinweis angeboten
    const noCoat = outfit("b", ["shirt", "zip", "chino", "sneaker"]);
    expect(scoreOutfit(noCoat, m, day("2026-12-01", -1))).toBeNull();
    const [fallback] = suggestForDay([noCoat], m, day("2026-12-01", -1));
    expect(fallback.outfitId).toBe("b");
    expect(fallback.warnings.join(" ")).toMatch(/zu kühl – eine warme Jacke/);
  });
});

describe("scoreOutfit", () => {
  it("schließt Outfits mit Teilen in der Wäsche aus", () => {
    expect(scoreOutfit(laundry, items, day("2026-12-01", 10))).toBeNull();
  });
  it("schließt deutlich unpassende Temperaturen aus", () => {
    expect(scoreOutfit(summer, items, day("2026-12-01", 2))).toBeNull();
  });
  it("warnt bei Kälte ohne wärmende Schicht und bei kürzlich getragen", () => {
    const s = scoreOutfit({ ...office, last_worn_on: "2026-11-30" }, items, day("2026-12-01", 9))!;
    expect(s.warnings).toEqual(expect.arrayContaining(["Bei der Kälte eine Jacke oder einen Pullover ergänzen", "Vor 1 Tag getragen"]));
  });
});

describe("suggestForDay", () => {
  it("wählt im Winter bei 10 °C das warme Outfit", () => {
    const [best] = suggestForDay(all, items, day("2026-12-01", 10));
    expect(best.outfitId).toBe("winter");
    expect(best.reasons).toContain("Passt zu 10 °C");
  });
  it("wählt im Sommer bei 25 °C das Sommer-Outfit", () => {
    const [best] = suggestForDay(all, items, day("2026-07-01", 25, { season: "summer" }));
    expect(best.outfitId).toBe("summer");
  });
  it("funktioniert ohne Wetter (nur Jahreszeit, Tragehistorie)", () => {
    expect(suggestForDay(all, items, day("2026-12-01", null)).length).toBeGreaterThan(0);
  });
});

describe("planDays", () => {
  it("wiederholt Outfits nicht, solange genug vorhanden sind", () => {
    const plan = planDays(all, items, [day("2026-12-01", 10), day("2026-12-02", 11)]);
    expect(plan[0].suggestion?.outfitId).toBe("winter");
    expect(plan[1].suggestion?.outfitId).toBe("office");
  });
});
