import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getForecast } from "@/lib/weather/open-meteo";
import { isWet, seasonOf, type DayWeather } from "@/lib/weather/weather";
import { getPickerItems } from "./outfits";
import { todayIn, addDays } from "./planning";

export type TripRow = {
  id: string;
  destination: string;
  latitude: number | null;
  longitude: number | null;
  start_date: string;
  end_date: string;
  activities: string[];
  special_occasions: string[];
  luggage_constraints: string | null;
  laundry_available: boolean | null;
  notes: string | null;
};

const TRIP_COLUMNS = "id, destination, latitude, longitude, start_date, end_date, activities, special_occasions, luggage_constraints, laundry_available, notes";

export const CARRY_ON = "Nur Handgepäck";
export const isCarryOn = (t: Pick<TripRow, "luggage_constraints">) => (t.luggage_constraints ?? "").includes("Handgepäck");

export function tripDays(t: Pick<TripRow, "start_date" | "end_date">): number {
  return Math.round((Date.parse(`${t.end_date}T12:00:00Z`) - Date.parse(`${t.start_date}T12:00:00Z`)) / 86_400_000) + 1;
}

export async function listTrips(): Promise<(TripRow & { packed: number; total: number })[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("trips")
    .select(`${TRIP_COLUMNS}, packing_lists(packing_list_items(is_packed))`)
    .order("start_date", { ascending: false })
    .limit(100);
  type Row = TripRow & { packing_lists: { packing_list_items: { is_packed: boolean }[] }[] };
  return ((data ?? []) as unknown as Row[]).map(({ packing_lists, ...t }) => {
    const items = packing_lists.flatMap((l) => l.packing_list_items);
    return { ...t, activities: t.activities ?? [], special_occasions: t.special_occasions ?? [], packed: items.filter((i) => i.is_packed).length, total: items.length };
  });
}

export type TripWeather =
  | { status: "ok"; days: DayWeather[]; tempMin: number; tempMax: number; wet: boolean; complete: boolean }
  | { status: "too_far" | "no_location" | "past" | "error" };

/** Vorhersage für die Reisetage (Open-Meteo liefert bis 16 Tage im Voraus). */
export async function tripWeather(t: TripRow): Promise<TripWeather> {
  if (t.latitude == null || t.longitude == null) return { status: "no_location" };
  const today = todayIn(null);
  if (t.end_date < today) return { status: "past" };
  if (t.start_date > addDays(today, 15)) return { status: "too_far" };
  try {
    const f = await getForecast({ latitude: t.latitude, longitude: t.longitude, timezone: "auto", location: t.destination, days: 16 });
    const days = f.days.filter((d) => d.date >= t.start_date && d.date <= t.end_date);
    if (!days.length) return { status: "too_far" };
    const temps = days.map((d) => [d.feelsMin ?? d.tempMin, d.feelsMax ?? d.tempMax]).flat();
    return {
      status: "ok",
      days,
      tempMin: Math.min(...temps),
      tempMax: Math.max(...temps),
      wet: days.filter((d) => isWet(d)).length >= Math.max(1, Math.ceil(days.length / 3)),
      complete: days.length === tripDays(t),
    };
  } catch (err) {
    console.error("[trip-weather]", (err as Error).message);
    return { status: "error" };
  }
}

/** Jahreszeiten der Reisetage (für Teile mit Jahreszeit-Angabe). */
export function tripSeasons(t: Pick<TripRow, "start_date" | "end_date">): string[] {
  const out = new Set<string>();
  for (let d = t.start_date; d <= t.end_date; d = addDays(d, 1)) out.add(seasonOf(d));
  return [...out];
}

export type PackingEntry = {
  id: string;
  itemId: string | null;
  label: string;
  brand: string | null;
  imageUrl: string | null;
  slot: string | null;
  quantity: number;
  isPacked: boolean;
  /** Für die Outfit-Zählung */
  primary_color: string | null;
  formality: number | null;
  seasons: string[];
};

export type TripDetail = {
  trip: TripRow;
  days: number;
  weather: TripWeather;
  list: { id: string; notes: string | null; entries: PackingEntry[] } | null;
};

export async function getTripDetail(id: string): Promise<TripDetail | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("trips")
    .select(`${TRIP_COLUMNS}, packing_lists(id, notes, created_at, packing_list_items(id, item_id, custom_label, quantity, is_packed, sort_order))`)
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  type Row = TripRow & {
    packing_lists: { id: string; notes: string | null; created_at: string; packing_list_items: { id: string; item_id: string | null; custom_label: string | null; quantity: number; is_packed: boolean; sort_order: number }[] }[];
  };
  const { packing_lists, ...trip } = data as unknown as Row;
  const t: TripRow = { ...trip, activities: trip.activities ?? [], special_occasions: trip.special_occasions ?? [] };
  const list = [...packing_lists].sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ?? null;

  let entries: PackingEntry[] = [];
  if (list) {
    const rows = [...list.packing_list_items].sort((a, b) => a.sort_order - b.sort_order);
    const ids = rows.map((r) => r.item_id).filter((x): x is string => Boolean(x));
    const pieces = ids.length ? await getPickerItems({ onlyIds: ids }) : [];
    const byId = new Map(pieces.map((p) => [p.id, p]));
    entries = rows.map((r) => {
      const p = r.item_id ? byId.get(r.item_id) : undefined;
      return {
        id: r.id,
        itemId: r.item_id,
        label: p?.name ?? r.custom_label ?? "Teil (gelöscht)",
        brand: p?.brand ?? null,
        imageUrl: p?.imageUrl ?? null,
        slot: p?.slot ?? null,
        quantity: r.quantity,
        isPacked: r.is_packed,
        primary_color: p?.primary_color ?? null,
        formality: p?.formality ?? null,
        seasons: p?.seasons ?? [],
      };
    });
  }
  return { trip: t, days: tripDays(t), weather: await tripWeather(t), list: list ? { id: list.id, notes: list.notes, entries } : null };
}
