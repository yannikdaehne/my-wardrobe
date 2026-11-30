import "server-only";
import { z } from "zod";
import type { DayWeather, Forecast } from "./weather";

/**
 * Open-Meteo (kostenlos, ohne Schlüssel, für nicht-kommerzielle Nutzung): Wettervorhersage und Ortssuche.
 * Übertragen werden nur gerundete Koordinaten bzw. der Suchbegriff. Antworten werden mit Zod geprüft
 * und 30 Minuten zwischengespeichert. Achtung bei kommerzieller Nutzung: Open-Meteo verlangt dann einen
 * kostenpflichtigen Tarif (siehe docs/DEPLOYMENT.md).
 */

const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";
const TIMEOUT_MS = 8000;

export class WeatherError extends Error {}

async function getJson(url: string, revalidate: number): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), next: { revalidate }, headers: { accept: "application/json" } });
  if (!res.ok) throw new WeatherError(`Wetterdienst antwortet mit ${res.status}`);
  return res.json();
}

const forecastSchema = z.object({
  timezone: z.string(),
  current: z.object({ temperature_2m: z.number(), weather_code: z.number(), wind_speed_10m: z.number().nullable().optional() }).optional(),
  daily: z.object({
    time: z.array(z.string()),
    weather_code: z.array(z.number().nullable()),
    temperature_2m_max: z.array(z.number().nullable()),
    temperature_2m_min: z.array(z.number().nullable()),
    apparent_temperature_max: z.array(z.number().nullable()).optional(),
    apparent_temperature_min: z.array(z.number().nullable()).optional(),
    precipitation_probability_max: z.array(z.number().nullable()).optional(),
    precipitation_sum: z.array(z.number().nullable()).optional(),
    wind_speed_10m_max: z.array(z.number().nullable()).optional(),
  }),
});

/** Koordinaten auf 2 Nachkommastellen (~1 km) runden – genauer braucht das Wetter nicht. */
export const roundCoord = (v: number) => Math.round(v * 100) / 100;

export async function getForecast(opts: { latitude: number; longitude: number; timezone?: string | null; location: string; days?: number }): Promise<Forecast> {
  const params = new URLSearchParams({
    latitude: String(roundCoord(opts.latitude)),
    longitude: String(roundCoord(opts.longitude)),
    timezone: opts.timezone || "auto",
    forecast_days: String(Math.min(16, Math.max(1, opts.days ?? 7))),
    current: "temperature_2m,weather_code,wind_speed_10m",
    daily:
      "weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max",
  });
  const parsed = forecastSchema.safeParse(await getJson(`${FORECAST_URL}?${params}`, 1800));
  if (!parsed.success) throw new WeatherError("Unerwartete Antwort des Wetterdienstes");
  const d = parsed.data.daily;
  const at = <T,>(arr: (T | null)[] | undefined, i: number) => (arr ? (arr[i] ?? null) : null);
  const days: DayWeather[] = [];
  d.time.forEach((date, i) => {
    const max = at(d.temperature_2m_max, i);
    const min = at(d.temperature_2m_min, i);
    const code = at(d.weather_code, i);
    if (max == null || min == null || code == null) return; // unvollständige Tage weglassen statt raten
    days.push({
      date,
      tempMin: Math.round(min),
      tempMax: Math.round(max),
      feelsMin: at(d.apparent_temperature_min, i) != null ? Math.round(at(d.apparent_temperature_min, i)!) : null,
      feelsMax: at(d.apparent_temperature_max, i) != null ? Math.round(at(d.apparent_temperature_max, i)!) : null,
      precipProbability: at(d.precipitation_probability_max, i),
      precipitationMm: at(d.precipitation_sum, i),
      windMaxKmh: at(d.wind_speed_10m_max, i) != null ? Math.round(at(d.wind_speed_10m_max, i)!) : null,
      code,
    });
  });
  const c = parsed.data.current;
  return {
    location: opts.location,
    timezone: parsed.data.timezone,
    current: c ? { temperature: Math.round(c.temperature_2m), code: c.weather_code, windKmh: c.wind_speed_10m != null ? Math.round(c.wind_speed_10m) : null } : null,
    days,
    fetchedAt: new Date().toISOString(),
  };
}

const geoSchema = z.object({
  results: z
    .array(
      z.object({
        name: z.string(),
        latitude: z.number(),
        longitude: z.number(),
        country: z.string().optional(),
        admin1: z.string().optional(),
        timezone: z.string().optional(),
      }),
    )
    .optional(),
});

export type Place = { name: string; label: string; latitude: number; longitude: number; timezone: string | null };

export async function searchPlaces(query: string): Promise<Place[]> {
  const q = query.trim().slice(0, 80);
  if (q.length < 2) return [];
  const params = new URLSearchParams({ name: q, count: "6", language: "de", format: "json" });
  const parsed = geoSchema.safeParse(await getJson(`${GEOCODING_URL}?${params}`, 86400));
  if (!parsed.success) throw new WeatherError("Unerwartete Antwort der Ortssuche");
  return (parsed.data.results ?? []).map((r) => ({
    name: r.name.slice(0, 120),
    label: [r.name, r.admin1, r.country].filter(Boolean).join(", ").slice(0, 200),
    latitude: roundCoord(r.latitude),
    longitude: roundCoord(r.longitude),
    timezone: r.timezone ?? null,
  }));
}
