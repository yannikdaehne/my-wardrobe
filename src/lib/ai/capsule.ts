import "server-only";
import { createHash } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { COLOR_NAMES } from "@/lib/wardrobe/vocabulary";
import { type CapsuleItem, type CapsuleTuning, capsuleTuningSchema, TYPE_INFO, validateTuning } from "@/lib/shopping/capsule";
import { generateStructured } from "./client";
import { CAPSULE_PROMPT_VERSION, CAPSULE_SYSTEM } from "./prompts/capsule";

export const CAPSULE_CACHE_FEATURE = "capsule_tuning";
const CACHE_KEY = "current";

export type StoredTuning = { tuning: CapsuleTuning; profileHash: string; promptVersion: string; createdAt: string };

/** Fingerabdruck der Eingaben – ändert sich das Profil, ist die Anpassung veraltet. */
export function tuningHash(profileLines: string[], base: CapsuleItem[]): string {
  return createHash("sha256")
    .update(JSON.stringify({ v: CAPSULE_PROMPT_VERSION, profileLines, base: base.map((b) => [b.key, b.quantity]) }))
    .digest("hex")
    .slice(0, 32);
}

export async function readTuning(): Promise<StoredTuning | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("analysis_cache").select("result").eq("feature", CAPSULE_CACHE_FEATURE).eq("cache_key", CACHE_KEY).maybeSingle();
  const r = data?.result as StoredTuning | undefined;
  if (!r?.tuning) return null;
  const parsed = capsuleTuningSchema.safeParse(r.tuning);
  return parsed.success ? { ...r, tuning: parsed.data } : null;
}

export async function deleteTuning() {
  const supabase = await createClient();
  await supabase.from("analysis_cache").delete().eq("feature", CAPSULE_CACHE_FEATURE).eq("cache_key", CACHE_KEY);
}

/** Einmalige Anpassung der Regel-Liste an das Profil (kostenpflichtig, ca. 0,01 USD). */
export async function tuneCapsule(userId: string, base: CapsuleItem[], profileLines: string[], dislikedColors: string[]): Promise<StoredTuning> {
  const list = base.map((b) => `${b.key}: ${b.label} ×${b.quantity} (${b.because})`).join("\n");
  const types = Object.entries(TYPE_INFO).map(([k, v]) => `${k} = ${v.label}`).join(", ");
  const tuning = await generateStructured({
    feature: "capsule_tuning",
    system: CAPSULE_SYSTEM,
    schema: capsuleTuningSchema,
    maxTokens: 2000,
    content: [
      {
        type: "text",
        text: `<grundgarderobe>\n${list}\n</grundgarderobe>\n\n<erlaubte_arten>\n${types}\n</erlaubte_arten>\n\n<farben>\n${COLOR_NAMES.join(", ")}\n</farben>\n\n<stilprofil>\n${profileLines.join("\n") || "Keine Angaben."}\n</stilprofil>`,
      },
    ],
    validate: (t) => validateTuning(t, base, dislikedColors),
  });
  const stored: StoredTuning = { tuning, profileHash: tuningHash(profileLines, base), promptVersion: CAPSULE_PROMPT_VERSION, createdAt: new Date().toISOString() };
  const supabase = await createClient();
  await supabase.from("analysis_cache").upsert(
    { user_id: userId, feature: CAPSULE_CACHE_FEATURE, cache_key: CACHE_KEY, result: stored, expires_at: null },
    { onConflict: "user_id,feature,cache_key" },
  );
  return stored;
}
