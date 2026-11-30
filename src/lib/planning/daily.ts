import type { Slot } from "@/lib/outfits/slots";

/**
 * Outfit des Tages und automatische Wochenplanung – rein rechnerisch aus gespeicherten Outfits.
 * Berücksichtigt: Verfügbarkeit aller Teile, Temperaturbereiche der Teile, Jahreszeit,
 * zuletzt getragen, Favorit/Bewertung, Kälte ohne wärmende Schicht. Keine KI, keine Kosten.
 */

export type PlanItem = {
  id: string;
  slot: Slot;
  status: string;
  temp_min_c: number | null;
  temp_max_c: number | null;
  seasons: string[];
};

export type PlanOutfit = {
  id: string;
  name: string;
  itemIds: string[];
  seasons: string[];
  temp_min_c: number | null;
  temp_max_c: number | null;
  is_favorite: boolean;
  rating: number | null;
  last_worn_on: string | null;
  wear_count: number;
  occasions: string[];
};

export type DayContext = {
  date: string; // YYYY-MM-DD
  season: "spring" | "summer" | "autumn" | "winter";
  /** Maßgebliche Temperatur (gefühlt) oder null, wenn kein Wetter vorliegt */
  temperature: number | null;
  wet: boolean;
};

export type Suggestion = { outfitId: string; score: number; reasons: string[]; warnings: string[] };

const WARM: Slot[] = ["outerwear", "mid_layer"];

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/** Temperaturbereich eines Outfits: Angabe am Outfit, sonst Schnittmenge der Teile (nur bekannte Werte). */
export function outfitTempRange(o: PlanOutfit, items: Map<string, PlanItem>): { min: number | null; max: number | null } {
  if (o.temp_min_c != null || o.temp_max_c != null) return { min: o.temp_min_c, max: o.temp_max_c };
  const parts = o.itemIds.map((id) => items.get(id)).filter((i): i is PlanItem => Boolean(i));
  const mins = parts.map((p) => p.temp_min_c).filter((v): v is number => v != null);
  const maxs = parts.map((p) => p.temp_max_c).filter((v): v is number => v != null);
  return { min: mins.length ? Math.max(...mins) : null, max: maxs.length ? Math.min(...maxs) : null };
}

/** Bewertet ein Outfit für einen Tag; null = heute nicht tragbar (Teil nicht verfügbar, viel zu warm/kalt). */
export function scoreOutfit(o: PlanOutfit, items: Map<string, PlanItem>, day: DayContext, recentlyPlanned: Set<string> = new Set()): Suggestion | null {
  const parts = o.itemIds.map((id) => items.get(id));
  if (!parts.length || parts.some((p) => !p)) return null;
  const unavailable = parts.filter((p) => p!.status !== "available");
  if (unavailable.length) return null;

  let score = 50;
  const reasons: string[] = [];
  const warnings: string[] = [];

  if (day.temperature != null) {
    const r = outfitTempRange(o, items);
    const t = day.temperature;
    const below = r.min != null && t < r.min ? r.min - t : 0;
    const above = r.max != null && t > r.max ? t - r.max : 0;
    if (below > 4 || above > 4) return null;
    if (below || above) {
      score -= 8 * (below + above);
      warnings.push(below ? `Eher zu kühl für ${t} °C` : `Eher zu warm für ${t} °C`);
    } else if (r.min != null || r.max != null) {
      score += 15;
      reasons.push(`Passt zu ${t} °C`);
    }
    const hasWarm = parts.some((p) => WARM.includes(p!.slot));
    if (t <= 10 && !hasWarm) {
      score -= 10;
      warnings.push("Bei der Kälte eine Jacke oder einen Pullover ergänzen");
    }
    if (day.wet && parts.some((p) => p!.slot === "outerwear")) {
      score += 5;
      reasons.push("Mit Oberschicht für Regen");
    }
  }

  const seasons = o.seasons.length ? o.seasons : [...new Set(parts.flatMap((p) => p!.seasons))];
  if (seasons.length) {
    if (seasons.includes(day.season)) {
      score += 8;
      reasons.push("Passt zur Jahreszeit");
    } else score -= 12;
  }

  if (o.last_worn_on) {
    const ago = daysBetween(o.last_worn_on, day.date);
    if (ago >= 0 && ago < 7) {
      score -= 25 - ago * 2;
      warnings.push(ago === 0 ? "Heute schon getragen" : `Vor ${ago} Tag${ago === 1 ? "" : "en"} getragen`);
    } else if (ago >= 14) {
      score += 6;
      reasons.push("Länger nicht getragen");
    }
  } else {
    score += 4;
    reasons.push("Noch nie getragen");
  }
  if (recentlyPlanned.has(o.id)) score -= 30;
  if (o.is_favorite) {
    score += 6;
    reasons.push("Favorit");
  }
  if (o.rating != null) score += (o.rating - 3) * 3;

  return { outfitId: o.id, score: Math.round(score), reasons, warnings };
}

/** Beste Vorschläge für einen Tag (absteigend), höchstens `limit`. Bei Gleichstand stabil nach ID. */
export function suggestForDay(outfits: PlanOutfit[], items: Map<string, PlanItem>, day: DayContext, opts: { limit?: number; avoid?: Set<string> } = {}): Suggestion[] {
  return outfits
    .map((o) => scoreOutfit(o, items, day, opts.avoid))
    .filter((s): s is Suggestion => s != null)
    .sort((a, b) => b.score - a.score || a.outfitId.localeCompare(b.outfitId))
    .slice(0, opts.limit ?? 3);
}

/**
 * Plant mehrere Tage: je Tag das beste Outfit, ohne Wiederholung innerhalb der Planung
 * (solange genug Outfits vorhanden sind). Tage ohne passenden Vorschlag bleiben leer.
 */
export function planDays(outfits: PlanOutfit[], items: Map<string, PlanItem>, days: DayContext[], alreadyPlanned: Set<string> = new Set()): { date: string; suggestion: Suggestion | null }[] {
  const used = new Set(alreadyPlanned);
  return days.map((day) => {
    const [best] = suggestForDay(outfits, items, day, { limit: 1, avoid: used });
    if (best) used.add(best.outfitId);
    return { date: day.date, suggestion: best ?? null };
  });
}
