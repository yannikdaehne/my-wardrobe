/**
 * Statistiken über den Kleiderschrank – reine Berechnung, unit-getestet.
 * Grundsätze: Unbekannte Preise werden nie als 0 gewertet, sondern gezählt; Kosten pro Tragen
 * gibt es nur für Teile mit Preis UND mindestens einem Tragen.
 */

export type StatItem = {
  id: string;
  name: string;
  brand: string | null;
  category: string | null;
  purchase_price: number | null;
  purchase_date: string | null;
  wear_count: number;
  last_worn_on: string | null;
  status: string;
  created_at: string;
};

export type WearEvent = { worn_on: string; itemIds: string[] };

export type CostPerWear = { id: string; cpw: number; price: number; wears: number };

export type WardrobeStats = {
  items: number;
  totalValue: number;
  priceUnknown: number;
  /** Durchschnittliche Kosten pro Tragen über alle getragenen Teile mit Preis */
  avgCpw: number | null;
  cpwBest: CostPerWear[];
  cpwWorst: CostPerWear[];
  neverWorn: { count: number; value: number; ids: string[] };
  /** Teile, die seit mindestens 90 Tagen nicht getragen wurden (und älter als 90 Tage im Schrank sind) */
  dormant: { count: number; ids: string[] };
  /** Anteil der Teile, die in den letzten 90 Tagen getragen wurden (0–1) */
  utilization: number | null;
  mostWorn: { id: string; wears: number }[];
  wearsByMonth: { month: string; outfits: number }[];
  spendByMonth: { month: string; amount: number; unknown: number }[];
  categoryWears: { category: string; wears: number; share: number }[];
  wearsLast30: number;
};

const dayMs = 86_400_000;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / dayMs);

/** Die letzten n Monate als YYYY-MM, ältester zuerst. */
export function lastMonths(today: string, n = 12): string[] {
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7)) - 1;
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(y, m - (n - 1 - i), 1));
    return d.toISOString().slice(0, 7);
  });
}

export function computeStats(itemsIn: StatItem[], wears: WearEvent[], today: string): WardrobeStats {
  const items = itemsIn.filter((i) => i.status !== "archived");
  const priced = items.filter((i) => i.purchase_price != null);
  const totalValue = round2(priced.reduce((s, i) => s + i.purchase_price!, 0));

  const cpw = priced
    .filter((i) => i.wear_count > 0)
    .map((i) => ({ id: i.id, price: i.purchase_price!, wears: i.wear_count, cpw: round2(i.purchase_price! / i.wear_count) }));
  const wornPrice = cpw.reduce((s, c) => s + c.price, 0);
  const wornCount = cpw.reduce((s, c) => s + c.wears, 0);
  const byCpw = [...cpw].sort((a, b) => a.cpw - b.cpw || a.id.localeCompare(b.id));

  const never = items.filter((i) => i.wear_count === 0);
  const dormant = items.filter((i) => {
    const inWardrobe = daysBetween(i.purchase_date ?? i.created_at.slice(0, 10), today);
    if (inWardrobe < 90) return false;
    return !i.last_worn_on || daysBetween(i.last_worn_on, today) >= 90;
  });
  const recent = items.filter((i) => i.last_worn_on && daysBetween(i.last_worn_on, today) < 90);

  const months = lastMonths(today, 12);
  const wearsByMonth = months.map((month) => ({ month, outfits: wears.filter((w) => w.worn_on.startsWith(month)).length }));
  const spendByMonth = months.map((month) => {
    const bought = items.filter((i) => i.purchase_date?.startsWith(month));
    return { month, amount: round2(bought.reduce((s, i) => s + (i.purchase_price ?? 0), 0)), unknown: bought.filter((i) => i.purchase_price == null).length };
  });

  const byId = new Map(itemsIn.map((i) => [i.id, i]));
  const cat = new Map<string, number>();
  let catTotal = 0;
  for (const w of wears) {
    if (daysBetween(w.worn_on, today) >= 90 || daysBetween(w.worn_on, today) < 0) continue;
    for (const id of w.itemIds) {
      const c = byId.get(id)?.category ?? "Ohne Kategorie";
      cat.set(c, (cat.get(c) ?? 0) + 1);
      catTotal++;
    }
  }
  const categoryWears = [...cat.entries()]
    .map(([category, n]) => ({ category, wears: n, share: catTotal ? n / catTotal : 0 }))
    .sort((a, b) => b.wears - a.wears);

  return {
    items: items.length,
    totalValue,
    priceUnknown: items.length - priced.length,
    avgCpw: wornCount ? round2(wornPrice / wornCount) : null,
    cpwBest: byCpw.slice(0, 5),
    // Nur Teile, die nicht schon unter den günstigsten stehen
    cpwWorst: byCpw.slice(Math.max(5, byCpw.length - 5)).reverse(),
    neverWorn: { count: never.length, value: round2(never.reduce((s, i) => s + (i.purchase_price ?? 0), 0)), ids: never.map((i) => i.id) },
    dormant: { count: dormant.length, ids: dormant.map((i) => i.id) },
    utilization: items.length ? recent.length / items.length : null,
    mostWorn: [...items].filter((i) => i.wear_count > 0).sort((a, b) => b.wear_count - a.wear_count).slice(0, 5).map((i) => ({ id: i.id, wears: i.wear_count })),
    wearsByMonth,
    spendByMonth,
    categoryWears,
    wearsLast30: wears.filter((w) => daysBetween(w.worn_on, today) >= 0 && daysBetween(w.worn_on, today) < 30).length,
  };
}

function round2(v: number) {
  return Math.round(v * 100) / 100;
}
