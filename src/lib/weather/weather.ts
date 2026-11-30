/**
 * Wetter-Hilfen (reine Logik, unit-getestet): Wettercodes (WMO) auf Deutsch, Tageswerte,
 * Einordnung für die Kleiderwahl.
 */

export type DayWeather = {
  date: string; // YYYY-MM-DD (Ortszeit)
  tempMin: number;
  tempMax: number;
  /** Gefühlte Höchst-/Tiefsttemperatur, falls geliefert */
  feelsMin: number | null;
  feelsMax: number | null;
  precipProbability: number | null; // %
  precipitationMm: number | null;
  windMaxKmh: number | null;
  code: number;
};

export type Forecast = {
  location: string;
  timezone: string;
  current: { temperature: number; code: number; windKmh: number | null } | null;
  days: DayWeather[];
  fetchedAt: string;
};

const CODES: Record<number, string> = {
  0: "Klar", 1: "Überwiegend klar", 2: "Teilweise bewölkt", 3: "Bedeckt",
  45: "Nebel", 48: "Reifnebel",
  51: "Leichter Nieselregen", 53: "Nieselregen", 55: "Starker Nieselregen", 56: "Gefrierender Niesel", 57: "Gefrierender Niesel",
  61: "Leichter Regen", 63: "Regen", 65: "Starker Regen", 66: "Gefrierender Regen", 67: "Gefrierender Regen",
  71: "Leichter Schneefall", 73: "Schneefall", 75: "Starker Schneefall", 77: "Schneegriesel",
  80: "Regenschauer", 81: "Regenschauer", 82: "Heftige Schauer", 85: "Schneeschauer", 86: "Schneeschauer",
  95: "Gewitter", 96: "Gewitter mit Hagel", 99: "Gewitter mit Hagel",
};

export function weatherLabel(code: number): string {
  return CODES[code] ?? "Wetter";
}

export type WeatherKind = "clear" | "cloudy" | "fog" | "rain" | "snow" | "storm";
export function weatherKind(code: number): WeatherKind {
  if (code <= 1) return "clear";
  if (code <= 3) return "cloudy";
  if (code === 45 || code === 48) return "fog";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  if (code >= 95) return "storm";
  return "rain";
}

/** Nass, wenn Regen/Schnee gemeldet ist oder die Wahrscheinlichkeit ≥ 50 % liegt. */
export function isWet(d: Pick<DayWeather, "code" | "precipProbability">): boolean {
  const k = weatherKind(d.code);
  return k === "rain" || k === "snow" || k === "storm" || (d.precipProbability ?? 0) >= 50;
}

/** Maßgebliche Temperatur für die Kleiderwahl: Mittel aus gefühltem Min/Max (sonst gemessen). */
export function dressTemperature(d: DayWeather): number {
  const lo = d.feelsMin ?? d.tempMin;
  const hi = d.feelsMax ?? d.tempMax;
  return Math.round((lo + hi) / 2);
}

/** Jahreszeit aus dem Datum (Nordhalbkugel, meteorologisch). */
export function seasonOf(date: string): "spring" | "summer" | "autumn" | "winter" {
  const m = Number(date.slice(5, 7));
  if (m >= 3 && m <= 5) return "spring";
  if (m >= 6 && m <= 8) return "summer";
  if (m >= 9 && m <= 11) return "autumn";
  return "winter";
}

/** Kurzer Kleidungshinweis aus dem Wetter. */
export function dressHint(d: DayWeather): string {
  const t = dressTemperature(d);
  const parts: string[] = [];
  if (t <= 0) parts.push("Wintermantel, Schal und warme Schuhe");
  else if (t <= 8) parts.push("Warme Jacke oder Mantel");
  else if (t <= 14) parts.push("Übergangsjacke oder Strick");
  else if (t <= 20) parts.push("Leichte Schicht für den Abend");
  else if (t <= 26) parts.push("Leichte Stoffe");
  else parts.push("Luftige Stoffe, Leinen oder Baumwolle");
  if (isWet(d)) parts.push("wasserfeste Schuhe/Jacke");
  if ((d.windMaxKmh ?? 0) >= 40) parts.push("windfeste Oberschicht");
  return parts.join(" · ");
}
