import "server-only";
import type { ModelType } from "@/lib/outfits/visualization";
import { defaultModelType, toPersonalProfile } from "@/lib/style/personal";
import { createClient } from "@/lib/supabase/server";

/** Voreinstellung für „Outfit am KI-Model“ aus der Mode-Abteilung im Stilprofil (Herren → Mann, Damen → Frau). */
export async function getDefaultModelType(): Promise<ModelType | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("style_preferences").select("department").maybeSingle();
  return defaultModelType(toPersonalProfile(data as Record<string, unknown> | null).department);
}
