import { describe, expect, it } from "vitest";
import { computeStats, lastMonths, type StatItem } from "./stats";

const item = (id: string, extra: Partial<StatItem> = {}): StatItem => ({
  id, name: id, brand: null, category: "Oberteile", purchase_price: null, purchase_date: null, wear_count: 0, last_worn_on: null, status: "available", created_at: "2026-01-01T10:00:00Z", ...extra,
});
const today = "2026-11-30";

describe("lastMonths", () => {
  it("liefert 12 Monate bis heute, über den Jahreswechsel", () => {
    const m = lastMonths("2026-02-10", 3);
    expect(m).toEqual(["2025-12", "2026-01", "2026-02"]);
    expect(lastMonths(today)).toHaveLength(12);
  });
});

describe("computeStats", () => {
  const items = [
    item("shirt", { purchase_price: 60, wear_count: 20, last_worn_on: "2026-11-20" }),
    item("coat", { purchase_price: 300, wear_count: 3, last_worn_on: "2026-02-01", category: "Jacken", purchase_date: "2025-11-01" }),
    item("tee", { purchase_price: null, wear_count: 5, last_worn_on: "2026-11-28" }),
    item("unused", { purchase_price: 90, purchase_date: "2026-11-05", created_at: "2026-11-05T10:00:00Z" }),
    item("old-unused", { purchase_price: null }),
    item("archived", { status: "archived", purchase_price: 1000 }),
  ];
  const wears = [
    { worn_on: "2026-11-28", itemIds: ["tee", "shirt"] },
    { worn_on: "2026-11-20", itemIds: ["shirt"] },
    { worn_on: "2026-02-01", itemIds: ["coat"] },
  ];
  const s = computeStats(items, wears, today);

  it("zählt unbekannte Preise nicht als 0 und ignoriert Archiviertes", () => {
    expect(s.items).toBe(5);
    expect(s.totalValue).toBe(450);
    expect(s.priceUnknown).toBe(2);
  });
  it("berechnet Kosten pro Tragen nur mit Preis und Tragen", () => {
    expect(s.cpwBest[0]).toEqual({ id: "shirt", price: 60, wears: 20, cpw: 3 });
    expect(s.cpwBest.map((c) => c.id)).toEqual(["shirt", "coat"]);
    expect(s.avgCpw).toBe(15.65); // 360 € / 23 Tragen
    expect(s.cpwWorst).toEqual([]); // bei ≤ 5 Teilen keine Doppelung
  });
  it("findet ungenutzte und lange nicht getragene Teile", () => {
    expect(s.neverWorn).toMatchObject({ count: 2, value: 90 });
    expect(s.dormant.ids.sort()).toEqual(["coat", "old-unused"]); // „unused“ ist erst 25 Tage im Schrank
    expect(s.utilization).toBeCloseTo(2 / 5);
  });
  it("verteilt Tragen auf Monate und Kategorien", () => {
    expect(s.wearsByMonth.at(-1)).toEqual({ month: "2026-11", outfits: 2 });
    expect(s.spendByMonth.at(-1)).toEqual({ month: "2026-11", amount: 90, unknown: 0 });
    expect(s.categoryWears).toEqual([{ category: "Oberteile", wears: 3, share: 1 }]);
    expect(s.wearsLast30).toBe(2);
  });
});
