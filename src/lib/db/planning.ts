import "server-only";
import { type DayContext, type PlanItem, type PlanOutfit, suggestForDay, type Suggestion } from "@/lib/planning/daily";
import { createClient } from "@/lib/supabase/server";
import { dressTemperature, isWet, seasonOf, type DayWeather } from "@/lib/weather/weather";
import { getPickerItems, listOutfits } from "./outfits";
import type { OutfitCard } from "./types";
import { getHomeSettings, getHomeWeather, type HomeWeather } from "./weather";

/** Heutiges Datum (YYYY-MM-DD) in der Zeitzone des Heimatorts bzw. Europe/Berlin. */
export function todayIn(timezone: string | null | undefined): string {
  try {
    return new Date().toLocaleDateString("sv-SE", { timeZone: timezone || "Europe/Berlin" });
  } catch {
    return new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
  }
}

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function dayContext(date: string, weather: DayWeather | undefined): DayContext {
  return { date, season: seasonOf(date), temperature: weather ? dressTemperature(weather) : null, wet: weather ? isWet(weather) : false };
}

type OutfitRow = {
  id: string;
  name: string;
  seasons: string[] | null;
  occasions: string[] | null;
  temp_min_c: number | null;
  temp_max_c: number | null;
  is_favorite: boolean;
  rating: number | null;
  last_worn_on: string | null;
  wear_count: number;
  outfit_items: { item_id: string }[];
};

/** Gespeicherte Outfits und Teile in der Form, die die Planung braucht. */
export async function loadPlanningData(): Promise<{ outfits: PlanOutfit[]; items: Map<string, PlanItem> }> {
  const supabase = await createClient();
  const [{ data }, pieces] = await Promise.all([
    supabase.from("outfits").select("id, name, seasons, occasions, temp_min_c, temp_max_c, is_favorite, rating, last_worn_on, wear_count, outfit_items(item_id)").limit(500),
    getPickerItems({ withImages: false }),
  ]);
  const outfits = ((data ?? []) as unknown as OutfitRow[]).map((o) => ({
    id: o.id,
    name: o.name,
    itemIds: o.outfit_items.map((i) => i.item_id),
    seasons: o.seasons ?? [],
    occasions: o.occasions ?? [],
    temp_min_c: o.temp_min_c,
    temp_max_c: o.temp_max_c,
    is_favorite: o.is_favorite,
    rating: o.rating,
    last_worn_on: o.last_worn_on,
    wear_count: o.wear_count,
  }));
  const items = new Map<string, PlanItem>(
    pieces.map((p) => [p.id, { id: p.id, slot: p.slot, status: p.status, temp_min_c: p.temp_min_c, temp_max_c: p.temp_max_c, seasons: p.seasons }]),
  );
  return { outfits, items };
}

export type CalendarEntryView = {
  id: string;
  date: string;
  status: "planned" | "worn" | "skipped";
  occasion: string | null;
  notes: string | null;
  outfit: OutfitCard | null;
};

export type DailyView = {
  date: string;
  weather: HomeWeather;
  today: DayWeather | null;
  /** Für heute bereits geplante/getragene Einträge */
  entries: CalendarEntryView[];
  suggestions: (Suggestion & { outfit: OutfitCard })[];
  outfitCount: number;
};

async function entriesBetween(from: string, to: string, cards: Map<string, OutfitCard>): Promise<CalendarEntryView[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("calendar_entries")
    .select("id, entry_date, status, occasion, notes, outfit_id")
    .gte("entry_date", from)
    .lte("entry_date", to)
    .order("entry_date")
    .order("created_at");
  return (data ?? []).map((e) => ({
    id: e.id as string,
    date: e.entry_date as string,
    status: e.status as CalendarEntryView["status"],
    occasion: (e.occasion as string | null) ?? null,
    notes: (e.notes as string | null) ?? null,
    outfit: e.outfit_id ? (cards.get(e.outfit_id as string) ?? null) : null,
  }));
}

/** Outfit des Tages: geplanter Eintrag oder bis zu drei berechnete Vorschläge mit Wetter. */
export async function getDailyView(): Promise<DailyView> {
  const home = await getHomeSettings();
  const date = todayIn(home.location?.timezone);
  const [weather, plan, cards] = await Promise.all([getHomeWeather(7), loadPlanningData(), listOutfits()]);
  const byId = new Map(cards.map((c) => [c.id, c]));
  const today = weather.status === "ok" ? (weather.forecast.days.find((d) => d.date === date) ?? null) : null;
  const entries = await entriesBetween(date, date, byId);
  const suggestions = suggestForDay(plan.outfits, plan.items, dayContext(date, today ?? undefined), { limit: 3 })
    .map((s) => ({ ...s, outfit: byId.get(s.outfitId)! }))
    .filter((s) => s.outfit);
  return { date, weather, today, entries, suggestions, outfitCount: plan.outfits.length };
}

export type CalendarView = {
  from: string;
  to: string;
  today: string;
  entries: CalendarEntryView[];
  weather: Record<string, DayWeather>;
  weatherStatus: HomeWeather["status"];
  outfits: OutfitCard[];
};

/** Kalenderdaten für einen Zeitraum inkl. Wetter (soweit vorhergesagt, max. 16 Tage) und Outfit-Auswahl. */
export async function getCalendarView(from: string, to: string): Promise<CalendarView> {
  const home = await getHomeSettings();
  const [weather, cards] = await Promise.all([getHomeWeather(16), listOutfits()]);
  const byId = new Map(cards.map((c) => [c.id, c]));
  const entries = await entriesBetween(from, to, byId);
  const w: Record<string, DayWeather> = {};
  if (weather.status === "ok") for (const d of weather.forecast.days) if (d.date >= from && d.date <= to) w[d.date] = d;
  return { from, to, today: todayIn(home.location?.timezone), entries, weather: w, weatherStatus: weather.status, outfits: cards };
}
