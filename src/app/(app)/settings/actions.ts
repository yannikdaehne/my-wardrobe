"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type SettingsState = { ok?: boolean; error?: string };

export async function updateProfile(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  const user = await requireUser();
  const parsed = z
    .object({ displayName: z.string().trim().max(100) })
    .safeParse({ displayName: formData.get("displayName") ?? "" });
  if (!parsed.success) return { error: "Der Name darf höchstens 100 Zeichen lang sein." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("user_profiles")
    .update({ display_name: parsed.data.displayName || null })
    .eq("id", user.id);
  if (error) return { error: "Das Profil konnte nicht gespeichert werden." };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function updateAiSettings(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  const user = await requireUser();
  const parsed = z
    .object({
      aiEnabled: z.boolean(),
      limit: z.coerce.number().min(0, { error: "Das Limit darf nicht negativ sein." }).max(1000, { error: "Maximal 1.000 USD." }),
    })
    .safeParse({ aiEnabled: formData.get("aiEnabled") === "on", limit: formData.get("limit") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Ungültige Eingabe." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("user_settings")
    .update({ ai_enabled: parsed.data.aiEnabled, ai_monthly_limit_usd: Math.round(parsed.data.limit * 100) / 100 })
    .eq("user_id", user.id);
  if (error) return { error: "Die KI-Einstellungen konnten nicht gespeichert werden." };
  revalidatePath("/settings");
  return { ok: true };
}

export async function updateThemePreference(theme: "system" | "light" | "dark") {
  const user = await requireUser();
  if (!["system", "light", "dark"].includes(theme)) return;
  const supabase = await createClient();
  await supabase.from("user_settings").update({ theme }).eq("user_id", user.id);
}

const placeSchema = z.object({
  name: z.string().trim().min(1).max(120),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  timezone: z.string().trim().max(60).regex(/^[A-Za-z_]+(\/[A-Za-z0-9_+-]+){0,2}$/).nullable(),
});

/** Orte suchen (Open-Meteo-Geocoding, kostenlos). Übertragen wird nur der Suchbegriff. */
export async function searchPlacesAction(query: string) {
  await requireUser();
  const q = z.string().trim().min(2).max(80).safeParse(query);
  if (!q.success) return { ok: false as const, error: "Bitte mindestens 2 Zeichen eingeben." };
  const { searchPlaces } = await import("@/lib/weather/open-meteo");
  try {
    return { ok: true as const, places: await searchPlaces(q.data) };
  } catch {
    return { ok: false as const, error: "Die Ortssuche ist gerade nicht erreichbar." };
  }
}

/** Heimatort speichern (Koordinaten auf ~1 km gerundet) oder entfernen (null). */
export async function saveHomeLocationAction(place: z.input<typeof placeSchema> | null): Promise<SettingsState> {
  const user = await requireUser();
  const supabase = await createClient();
  let row: Record<string, unknown> = { home_location_name: null, home_latitude: null, home_longitude: null, home_timezone: null };
  if (place) {
    const p = placeSchema.safeParse(place);
    if (!p.success) return { error: "Ungültiger Ort." };
    const round = (v: number) => Math.round(v * 100) / 100;
    row = { home_location_name: p.data.name, home_latitude: round(p.data.latitude), home_longitude: round(p.data.longitude), home_timezone: p.data.timezone };
  }
  const { error } = await supabase.from("user_settings").update(row).eq("user_id", user.id);
  if (error) return { error: "Der Ort konnte nicht gespeichert werden." };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function setWeatherEnabledAction(enabled: boolean): Promise<SettingsState> {
  const user = await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.from("user_settings").update({ weather_enabled: Boolean(enabled) }).eq("user_id", user.id);
  if (error) return { error: "Konnte nicht gespeichert werden." };
  revalidatePath("/", "layout");
  return { ok: true };
}
