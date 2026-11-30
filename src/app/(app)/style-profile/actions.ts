"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { AiError } from "@/lib/ai/errors";
import { learnedPreferenceSchema, styleProfileSchema, type StyleProfileInput } from "@/lib/style/schema";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "../wardrobe/actions";

const uuid = z.uuid();
const first = (e: z.ZodError) => e.issues[0]?.message ?? "Ungültige Eingabe.";

export async function saveStyleProfile(input: StyleProfileInput): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = styleProfileSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: first(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.from("style_preferences").upsert({ user_id: user.id, ...parsed.data }, { onConflict: "user_id" });
  if (error) return { ok: false, error: "Das Stilprofil konnte nicht gespeichert werden." };
  revalidatePath("/style-profile");
  return { ok: true };
}

export async function addLearnedPreference(input: z.input<typeof learnedPreferenceSchema>): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = learnedPreferenceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: first(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase
    .from("learned_preferences")
    .insert({ ...parsed.data, user_id: user.id, source: "manual", confidence: 1, user_edited: true });
  if (error) return { ok: false, error: "Konnte nicht gespeichert werden." };
  revalidatePath("/style-profile");
  return { ok: true };
}

export async function updateLearnedPreference(id: string, input: z.input<typeof learnedPreferenceSchema>): Promise<ActionResult> {
  await requireUser();
  const parsed = learnedPreferenceSchema.safeParse(input);
  if (!uuid.safeParse(id).success || !parsed.success) return { ok: false, error: parsed.success ? "Ungültige ID." : first(parsed.error) };
  const supabase = await createClient();
  // Vom Nutzer korrigierte Präferenzen gelten als sicher und werden beim Lernen nicht überschrieben
  const { error } = await supabase.from("learned_preferences").update({ ...parsed.data, user_edited: true, confidence: 1 }).eq("id", id);
  if (error) return { ok: false, error: "Konnte nicht gespeichert werden." };
  revalidatePath("/style-profile");
  return { ok: true };
}

export async function setLearnedPreferenceActive(id: string, active: boolean): Promise<ActionResult> {
  await requireUser();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Ungültige ID." };
  const supabase = await createClient();
  const { error } = await supabase.from("learned_preferences").update({ is_active: Boolean(active), user_edited: true }).eq("id", id);
  if (error) return { ok: false, error: "Konnte nicht gespeichert werden." };
  revalidatePath("/style-profile");
  return { ok: true };
}

export async function deleteLearnedPreference(id: string): Promise<ActionResult> {
  await requireUser();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Ungültige ID." };
  const supabase = await createClient();
  const { error } = await supabase.from("learned_preferences").delete().eq("id", id);
  if (error) return { ok: false, error: "Konnte nicht gelöscht werden." };
  revalidatePath("/style-profile");
  return { ok: true };
}

export async function learnFromFeedbackAction(): Promise<ActionResult<{ processed: number; created: number; updated: number }>> {
  await requireUser();
  const { learnFromFeedback } = await import("@/lib/ai/feedback-learning");
  try {
    const r = await learnFromFeedback();
    revalidatePath("/style-profile");
    return { ok: true, data: r };
  } catch (err) {
    if (err instanceof AiError) return { ok: false, error: err.message };
    console.error("[feedback-learning]", err);
    return { ok: false, error: "Das Feedback konnte nicht ausgewertet werden." };
  }
}
