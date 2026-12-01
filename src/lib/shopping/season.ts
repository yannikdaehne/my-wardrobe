/**
 * Welche Jahreszeiten zählen für Kaufideen gerade? Aktuelle Saison plus – rund sieben Wochen
 * vor dem Wechsel – die kommende (man kauft meist etwas vor). Nordhalbkugel, meteorologisch.
 */

export type SeasonKey = "spring" | "summer" | "autumn" | "winter";

const ORDER: SeasonKey[] = ["winter", "spring", "summer", "autumn"];
/** Beginn je Saison (Monat 0-basiert, Tag) */
const START: Record<SeasonKey, [number, number]> = { spring: [2, 1], summer: [5, 1], autumn: [8, 1], winter: [11, 1] };
const LEAD_DAYS = 49;

export function seasonOf(date: Date): SeasonKey {
  const m = date.getMonth();
  return m <= 1 || m === 11 ? "winter" : m <= 4 ? "spring" : m <= 7 ? "summer" : "autumn";
}

export type SeasonFocus = {
  current: SeasonKey;
  /** Kommende Saison, sobald sie in Sicht ist, mit Datum ihres Beginns */
  upcoming: { season: SeasonKey; from: Date } | null;
  /** Übernächste Saison – nur für den eingeklappten Bereich „Für später“ */
  later: SeasonKey[];
};

export function seasonFocus(today = new Date()): SeasonFocus {
  const current = seasonOf(today);
  const next = ORDER[(ORDER.indexOf(current) + 1) % 4];
  const [m, d] = START[next];
  let from = new Date(today.getFullYear(), m, d);
  if (from <= today) from = new Date(today.getFullYear() + 1, m, d);
  const days = (from.getTime() - today.getTime()) / 86_400_000;
  const upcoming = days <= LEAD_DAYS ? { season: next, from } : null;
  const used = new Set<SeasonKey>([current, ...(upcoming ? [upcoming.season] : [])]);
  return { current, upcoming, later: ORDER.filter((s) => !used.has(s)) };
}

/** Ist ein Teil (bzw. eine Kaufidee) jetzt relevant? Ohne Jahreszeit-Angabe gilt es als ganzjährig. */
export function isSeasonRelevant(seasons: string[], focus: SeasonFocus): boolean {
  if (!seasons.length) return true;
  return seasons.includes(focus.current) || (focus.upcoming != null && seasons.includes(focus.upcoming.season));
}
