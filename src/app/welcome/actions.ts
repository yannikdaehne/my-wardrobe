"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/app/(app)/wardrobe/actions";
import { requireUser } from "@/lib/auth";
import { onboardingSchema, type OnboardingInput } from "@/lib/style/schema";
import { createClient } from "@/lib/supabase/server";

/**
 * Fragenkatalog abschließen. Mit Antworten werden nur die abgefragten Felder gespeichert
 * (andere Angaben im Stilprofil bleiben unberührt); `null` = übersprungen.
 */
export async function completeOnboarding(input: OnboardingInput | null): Promise<ActionResult> {
  const user = await requireUser();
  const supabase = await createClient();
  if (input) {
    const parsed = onboardingSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Ungültige Eingabe." };
    const { error } = await supabase.from("style_preferences").upsert({ user_id: user.id, ...parsed.data }, { onConflict: "user_id" });
    if (error) return { ok: false, error: "Deine Angaben konnten nicht gespeichert werden." };
  }
  const { error } = await supabase
    .from("user_settings")
    .upsert({ user_id: user.id, onboarding_completed_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) return { ok: false, error: "Konnte nicht gespeichert werden." };
  revalidatePath("/", "layout");
  return { ok: true };
}
