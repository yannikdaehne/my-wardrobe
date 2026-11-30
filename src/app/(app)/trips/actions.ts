"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { getPickerItems } from "@/lib/db/outfits";
import { CARRY_ON, getTripDetail, isCarryOn, tripSeasons, tripWeather } from "@/lib/db/trips";
import { planPacking } from "@/lib/planning/packing";
import { createClient } from "@/lib/supabase/server";

type Result<T = undefined> = ({ ok: true } & (T extends undefined ? object : { data: T })) | { ok: false; error: string };

const uuid = z.uuid();
const textList = z.array(z.string().trim().min(1).max(60)).max(12);

const tripSchema = z
  .object({
    destination: z.string().trim().min(1).max(200),
    latitude: z.number().min(-90).max(90).nullable(),
    longitude: z.number().min(-180).max(180).nullable(),
    startDate: z.iso.date(),
    endDate: z.iso.date(),
    activities: textList,
    specialOccasions: textList,
    carryOnOnly: z.boolean(),
    laundryAvailable: z.boolean().nullable(),
    notes: z.string().trim().max(4000).nullable(),
  })
  .refine((t) => t.endDate >= t.startDate, { message: "Das Ende darf nicht vor dem Beginn liegen.", path: ["endDate"] })
  .refine((t) => (Date.parse(t.endDate) - Date.parse(t.startDate)) / 86_400_000 <= 60, { message: "Höchstens 60 Tage.", path: ["endDate"] });
export type TripInput = z.input<typeof tripSchema>;

function toRow(t: z.output<typeof tripSchema>) {
  const round = (v: number | null) => (v == null ? null : Math.round(v * 100) / 100);
  return {
    destination: t.destination,
    latitude: t.latitude == null || t.longitude == null ? null : round(t.latitude),
    longitude: t.latitude == null || t.longitude == null ? null : round(t.longitude),
    start_date: t.startDate,
    end_date: t.endDate,
    activities: t.activities,
    special_occasions: t.specialOccasions,
    luggage_constraints: t.carryOnOnly ? CARRY_ON : null,
    laundry_available: t.laundryAvailable,
    notes: t.notes || null,
  };
}

function revalidateTrips(id?: string) {
  revalidatePath("/trips");
  if (id) revalidatePath(`/trips/${id}`);
}

export async function saveTripAction(id: string | null, input: TripInput): Promise<Result<{ id: string }>> {
  const user = await requireUser();
  const p = tripSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Bitte prüfe die Angaben." };
  const supabase = await createClient();
  if (id) {
    if (!uuid.safeParse(id).success) return { ok: false, error: "Ungültige ID." };
    const { error, count } = await supabase.from("trips").update(toRow(p.data), { count: "exact" }).eq("id", id);
    if (error || !count) return { ok: false, error: "Die Reise konnte nicht gespeichert werden." };
    revalidateTrips(id);
    return { ok: true, data: { id } };
  }
  const { data, error } = await supabase.from("trips").insert({ ...toRow(p.data), user_id: user.id }).select("id").single();
  if (error || !data) return { ok: false, error: "Die Reise konnte nicht gespeichert werden." };
  revalidateTrips();
  return { ok: true, data: { id: data.id } };
}

export async function deleteTripAction(id: string): Promise<Result> {
  await requireUser();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Ungültige ID." };
  const supabase = await createClient();
  const { error, count } = await supabase.from("trips").delete({ count: "exact" }).eq("id", id);
  if (error || !count) return { ok: false, error: "Die Reise konnte nicht gelöscht werden." };
  revalidateTrips();
  return { ok: true };
}

/** Packliste (neu) erstellen: Mengen + passende Teile aus dem Schrank + allgemeine Einträge. Ersetzt eine bestehende Liste. */
export async function generatePackingListAction(tripId: string): Promise<Result<{ outfits: number; missing: { slot: string; needed: number; found: number }[] }>> {
  const user = await requireUser();
  if (!uuid.safeParse(tripId).success) return { ok: false, error: "Ungültige ID." };
  const detail = await getTripDetail(tripId);
  if (!detail) return { ok: false, error: "Reise nicht gefunden." };
  const t = detail.trip;
  const weather = await tripWeather(t);
  const [pieces] = await Promise.all([getPickerItems({ withImages: false })]);
  const plan = planPacking(
    {
      days: detail.days,
      tempMin: weather.status === "ok" ? weather.tempMin : null,
      tempMax: weather.status === "ok" ? weather.tempMax : null,
      seasons: tripSeasons(t),
      laundry: t.laundry_available === true,
      carryOnOnly: isCarryOn(t),
      formalOccasion: t.special_occasions.length > 0,
      activities: t.activities,
      wet: weather.status === "ok" ? weather.wet : false,
    },
    pieces.map((p) => ({
      id: p.id, name: p.name, slot: p.slot, categoryLabel: p.categoryLabel, primary_color: p.primary_color, formality: p.formality, seasons: p.seasons,
      temp_min_c: p.temp_min_c, temp_max_c: p.temp_max_c, status: p.status, is_favorite: p.is_favorite, wear_count: p.wear_count,
    })),
  );

  const supabase = await createClient();
  await supabase.from("packing_lists").delete().eq("trip_id", tripId);
  const { data: list, error } = await supabase.from("packing_lists").insert({ user_id: user.id, trip_id: tripId, name: `Packliste ${t.destination}`.slice(0, 200) }).select("id").single();
  if (error || !list) return { ok: false, error: "Die Packliste konnte nicht angelegt werden." };
  const rows = [
    ...plan.items.map((i, idx) => ({ user_id: user.id, packing_list_id: list.id, item_id: i.id, quantity: 1, sort_order: idx })),
    ...plan.custom.map((c, idx) => ({ user_id: user.id, packing_list_id: list.id, custom_label: c.label, quantity: Math.min(99, c.quantity), sort_order: 1000 + idx })),
  ];
  if (rows.length) {
    const { error: e2 } = await supabase.from("packing_list_items").insert(rows);
    if (e2) return { ok: false, error: "Die Packliste konnte nicht gespeichert werden." };
  }
  revalidateTrips(tripId);
  return { ok: true, data: { outfits: plan.outfits, missing: plan.missing } };
}

export async function togglePackedAction(entryId: string, packed: boolean): Promise<Result> {
  await requireUser();
  if (!uuid.safeParse(entryId).success) return { ok: false, error: "Ungültige ID." };
  const supabase = await createClient();
  const { error, count } = await supabase.from("packing_list_items").update({ is_packed: Boolean(packed) }, { count: "exact" }).eq("id", entryId);
  if (error || !count) return { ok: false, error: "Konnte nicht gespeichert werden." };
  return { ok: true };
}

export async function removePackingEntryAction(tripId: string, entryId: string): Promise<Result> {
  await requireUser();
  if (!uuid.safeParse(entryId).success || !uuid.safeParse(tripId).success) return { ok: false, error: "Ungültige ID." };
  const supabase = await createClient();
  const { error } = await supabase.from("packing_list_items").delete().eq("id", entryId);
  if (error) return { ok: false, error: "Konnte nicht entfernt werden." };
  revalidateTrips(tripId);
  return { ok: true };
}

const addSchema = z.object({
  tripId: z.uuid(),
  listId: z.uuid(),
  itemId: z.uuid().nullable(),
  label: z.string().trim().max(200).nullable(),
  quantity: z.number().int().min(1).max(99).default(1),
});

export async function addPackingEntryAction(input: z.input<typeof addSchema>): Promise<Result> {
  const user = await requireUser();
  const p = addSchema.safeParse(input);
  if (!p.success || (!p.data.itemId && !p.data.label)) return { ok: false, error: "Bitte ein Teil wählen oder eine Bezeichnung eingeben." };
  const supabase = await createClient();
  const { data: last } = await supabase.from("packing_list_items").select("sort_order").eq("packing_list_id", p.data.listId).lt("sort_order", 1000).order("sort_order", { ascending: false }).limit(1).maybeSingle();
  const { error } = await supabase.from("packing_list_items").insert({
    user_id: user.id,
    packing_list_id: p.data.listId,
    item_id: p.data.itemId,
    custom_label: p.data.itemId ? null : p.data.label,
    quantity: p.data.quantity,
    sort_order: p.data.itemId ? ((last?.sort_order as number | undefined) ?? -1) + 1 : 1500,
  });
  if (error) return { ok: false, error: error.code === "23503" ? "Liste oder Teil nicht gefunden." : "Konnte nicht hinzugefügt werden." };
  revalidateTrips(p.data.tripId);
  return { ok: true };
}

export async function createEmptyPackingListAction(tripId: string): Promise<Result> {
  const user = await requireUser();
  if (!uuid.safeParse(tripId).success) return { ok: false, error: "Ungültige ID." };
  const supabase = await createClient();
  const { data: trip } = await supabase.from("trips").select("destination").eq("id", tripId).maybeSingle();
  if (!trip) return { ok: false, error: "Reise nicht gefunden." };
  const { error } = await supabase.from("packing_lists").insert({ user_id: user.id, trip_id: tripId, name: `Packliste ${trip.destination}`.slice(0, 200) });
  if (error) return { ok: false, error: "Konnte nicht angelegt werden." };
  revalidateTrips(tripId);
  return { ok: true };
}
