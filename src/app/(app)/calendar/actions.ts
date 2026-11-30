"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireUser } from "@/lib/auth";
import { addDays, dayContext, loadPlanningData, todayIn } from "@/lib/db/planning";
import { getHomeSettings, getHomeWeather } from "@/lib/db/weather";
import { planDays } from "@/lib/planning/daily";
import { createClient } from "@/lib/supabase/server";
import type { DayWeather } from "@/lib/weather/weather";

type Result<T = undefined> = ({ ok: true } & (T extends undefined ? object : { data: T })) | { ok: false; error: string };

const uuid = z.uuid();
const date = z.iso.date();

function revalidateCalendar() {
  revalidatePath("/calendar");
  revalidatePath("/");
  revalidatePath("/outfits");
  revalidatePath("/wardrobe");
}

async function today() {
  return todayIn((await getHomeSettings()).location?.timezone);
}

function snapshot(d: DayWeather | undefined) {
  return d ? { tempMin: d.tempMin, tempMax: d.tempMax, code: d.code, precipProbability: d.precipProbability, savedAt: new Date().toISOString() } : null;
}

async function weatherFor(dates: string[]): Promise<Map<string, DayWeather>> {
  const w = await getHomeWeather(16);
  const map = new Map<string, DayWeather>();
  if (w.status === "ok") for (const d of w.forecast.days) if (dates.includes(d.date)) map.set(d.date, d);
  return map;
}

const planSchema = z.object({
  entryId: z.uuid().nullable(),
  date,
  outfitId: z.uuid().nullable(),
  occasion: z.string().trim().max(120).nullable(),
  notes: z.string().trim().max(2000).nullable(),
});

/** Tag planen bzw. geplanten Eintrag ändern. Getragene Einträge bleiben unverändert. */
export async function planEntryAction(input: z.input<typeof planSchema>): Promise<Result<{ id: string }>> {
  const user = await requireUser();
  const p = planSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "Ungültige Angaben." };
  const v = p.data;
  if (!v.outfitId && !v.occasion && !v.notes) return { ok: false, error: "Bitte ein Outfit wählen oder einen Anlass bzw. eine Notiz eintragen." };
  const supabase = await createClient();
  if (v.outfitId) {
    const { data } = await supabase.from("outfits").select("id").eq("id", v.outfitId).maybeSingle();
    if (!data) return { ok: false, error: "Das Outfit wurde nicht gefunden." };
  }
  const weather = (await weatherFor([v.date])).get(v.date);
  const row = { entry_date: v.date, outfit_id: v.outfitId, occasion: v.occasion || null, notes: v.notes || null, weather_snapshot: snapshot(weather) };
  if (v.entryId) {
    const { error, count } = await supabase.from("calendar_entries").update(row, { count: "exact" }).eq("id", v.entryId).neq("status", "worn");
    if (error || !count) return { ok: false, error: "Der Eintrag konnte nicht geändert werden (bereits als getragen bestätigt?)." };
    revalidateCalendar();
    return { ok: true, data: { id: v.entryId } };
  }
  const { data, error } = await supabase.from("calendar_entries").insert({ ...row, user_id: user.id, status: "planned" }).select("id").single();
  if (error || !data) return { ok: false, error: "Der Eintrag konnte nicht gespeichert werden." };
  revalidateCalendar();
  return { ok: true, data: { id: data.id } };
}

export async function deleteEntryAction(id: string): Promise<Result> {
  await requireUser();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Ungültige ID." };
  const supabase = await createClient();
  // Zugehörige Trage-Einträge bleiben erhalten (Verknüpfung wird per FK gelöst) – sie werden nur dort gelöscht, wo der Nutzer es ausdrücklich tut
  const { error, count } = await supabase.from("calendar_entries").delete({ count: "exact" }).eq("id", id);
  if (error || !count) return { ok: false, error: "Der Eintrag konnte nicht gelöscht werden." };
  revalidateCalendar();
  return { ok: true };
}

export async function skipEntryAction(id: string): Promise<Result> {
  await requireUser();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Ungültige ID." };
  const supabase = await createClient();
  const { error, count } = await supabase.from("calendar_entries").update({ status: "skipped" }, { count: "exact" }).eq("id", id).eq("status", "planned");
  if (error || !count) return { ok: false, error: "Konnte nicht geändert werden." };
  revalidateCalendar();
  return { ok: true };
}

/** Trage-Ereignis mit allen Teilen des Outfits anlegen (Zähler/Wäsche pflegen die Trigger). */
async function recordWear(supabase: SupabaseClient, userId: string, outfitId: string, wornOn: string, entryId: string): Promise<string | null> {
  const { data: rows } = await supabase.from("outfit_items").select("item_id").eq("outfit_id", outfitId);
  const itemIds = [...new Set((rows ?? []).map((r) => r.item_id as string))];
  if (!itemIds.length) return "Das Outfit enthält keine Teile.";
  const { data: wear, error } = await supabase
    .from("outfit_wear_history")
    .insert({ user_id: userId, outfit_id: outfitId, calendar_entry_id: entryId, worn_on: wornOn })
    .select("id")
    .single();
  if (error || !wear) return "Konnte nicht gespeichert werden.";
  const { error: itemsError } = await supabase.from("wear_history_items").insert(itemIds.map((item_id) => ({ wear_id: wear.id, item_id, user_id: userId })));
  if (itemsError) {
    await supabase.from("outfit_wear_history").delete().eq("id", wear.id);
    return "Konnte nicht gespeichert werden.";
  }
  return null;
}

/** Ausdrückliche Bestätigung „getragen“ für einen geplanten Eintrag (nur heute oder früher). */
export async function confirmWornAction(id: string): Promise<Result> {
  const user = await requireUser();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Ungültige ID." };
  const supabase = await createClient();
  const { data: entry } = await supabase.from("calendar_entries").select("id, entry_date, status, outfit_id").eq("id", id).maybeSingle();
  if (!entry) return { ok: false, error: "Eintrag nicht gefunden." };
  if (entry.status === "worn") return { ok: true };
  if (!entry.outfit_id) return { ok: false, error: "Für diesen Tag ist kein Outfit geplant." };
  if ((entry.entry_date as string) > (await today())) return { ok: false, error: "Ein Tag in der Zukunft kann noch nicht als getragen bestätigt werden." };
  const err = await recordWear(supabase, user.id, entry.outfit_id as string, entry.entry_date as string, id);
  if (err) return { ok: false, error: err };
  await supabase.from("calendar_entries").update({ status: "worn" }).eq("id", id);
  revalidateCalendar();
  return { ok: true };
}

/** „Heute getragen“ direkt aus dem Outfit des Tages: legt den Kalendereintrag an und bestätigt ihn. */
export async function wearTodayAction(outfitId: string): Promise<Result> {
  const user = await requireUser();
  if (!uuid.safeParse(outfitId).success) return { ok: false, error: "Ungültige ID." };
  const supabase = await createClient();
  const d = await today();
  const weather = (await weatherFor([d])).get(d);
  const { data: existing } = await supabase.from("calendar_entries").select("id, status").eq("entry_date", d).eq("outfit_id", outfitId).maybeSingle();
  let entryId = existing?.id as string | undefined;
  if (existing?.status === "worn") return { ok: true };
  if (!entryId) {
    const { data, error } = await supabase
      .from("calendar_entries")
      .insert({ user_id: user.id, entry_date: d, outfit_id: outfitId, status: "planned", weather_snapshot: snapshot(weather) })
      .select("id")
      .single();
    if (error || !data) return { ok: false, error: "Konnte nicht gespeichert werden." };
    entryId = data.id;
  }
  const err = await recordWear(supabase, user.id, outfitId, d, entryId!);
  if (err) return { ok: false, error: err };
  await supabase.from("calendar_entries").update({ status: "worn" }).eq("id", entryId!);
  revalidateCalendar();
  return { ok: true };
}

/** Freie Tage ab `start` automatisch mit passenden Outfits planen (Wetter, Jahreszeit, keine Wiederholung). */
export async function autoPlanAction(start: string, days = 7): Promise<Result<{ planned: number; skipped: number }>> {
  const user = await requireUser();
  const p = z.object({ start: date, days: z.number().int().min(1).max(14) }).safeParse({ start, days });
  if (!p.success) return { ok: false, error: "Ungültiger Zeitraum." };
  const first = p.data.start < (await today()) ? await today() : p.data.start;
  const dates = Array.from({ length: p.data.days }, (_, i) => addDays(first, i));
  const supabase = await createClient();
  const { data: existing } = await supabase.from("calendar_entries").select("entry_date, outfit_id").gte("entry_date", addDays(first, -6)).lte("entry_date", dates.at(-1)!);
  const taken = new Set((existing ?? []).filter((e) => dates.includes(e.entry_date as string)).map((e) => e.entry_date as string));
  const recent = new Set((existing ?? []).map((e) => e.outfit_id as string | null).filter((x): x is string => Boolean(x)));
  const free = dates.filter((d) => !taken.has(d));
  if (!free.length) return { ok: true, data: { planned: 0, skipped: 0 } };

  const [plan, weather] = await Promise.all([loadPlanningData(), weatherFor(free)]);
  if (!plan.outfits.length) return { ok: false, error: "Es gibt noch keine gespeicherten Outfits zum Planen." };
  const result = planDays(plan.outfits, plan.items, free.map((d) => dayContext(d, weather.get(d))), recent);
  const rows = result
    .filter((r) => r.suggestion)
    .map((r) => ({ user_id: user.id, entry_date: r.date, outfit_id: r.suggestion!.outfitId, status: "planned", notes: null, weather_snapshot: snapshot(weather.get(r.date)) }));
  if (rows.length) {
    const { error } = await supabase.from("calendar_entries").insert(rows);
    if (error) return { ok: false, error: "Die Planung konnte nicht gespeichert werden." };
  }
  revalidateCalendar();
  return { ok: true, data: { planned: rows.length, skipped: free.length - rows.length } };
}
