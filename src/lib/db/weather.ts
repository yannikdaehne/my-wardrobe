import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getForecast } from "@/lib/weather/open-meteo";
import type { Forecast } from "@/lib/weather/weather";

export type HomeWeather =
  | { status: "ok"; forecast: Forecast }
  | { status: "disabled" | "no_location" }
  | { status: "error"; message: string };

export type HomeLocation = { name: string; latitude: number; longitude: number; timezone: string | null } | null;

export async function getHomeSettings(): Promise<{ weatherEnabled: boolean; location: HomeLocation; useDeviceLocation: boolean }> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("user_settings")
    .select("weather_enabled, use_device_location, home_location_name, home_latitude, home_longitude, home_timezone")
    .maybeSingle();
  const location =
    data?.home_latitude != null && data?.home_longitude != null
      ? { name: (data.home_location_name as string | null) ?? "Mein Ort", latitude: Number(data.home_latitude), longitude: Number(data.home_longitude), timezone: (data.home_timezone as string | null) ?? null }
      : null;
  return { weatherEnabled: data?.weather_enabled ?? true, location, useDeviceLocation: data?.use_device_location ?? false };
}

/** Wettervorhersage für den Heimatort (7 Tage, bzw. `days`). Fehler werden als Status geliefert, nie geraten. */
export async function getHomeWeather(days = 7): Promise<HomeWeather> {
  const s = await getHomeSettings();
  if (!s.weatherEnabled) return { status: "disabled" };
  if (!s.location) return { status: "no_location" };
  try {
    return { status: "ok", forecast: await getForecast({ ...s.location, location: s.location.name, days }) };
  } catch (err) {
    console.error("[weather]", (err as Error).message);
    return { status: "error", message: "Das Wetter konnte gerade nicht geladen werden." };
  }
}
