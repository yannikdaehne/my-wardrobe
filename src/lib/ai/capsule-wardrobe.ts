import "server-only";
import { createHash } from "node:crypto";
import { buildCatalog, type CatalogItem } from "@/lib/outfits/catalog";
import { typesFor } from "@/lib/shopping/capsule";
import {
  CAPSULE_SEASONS,
  CAPSULE_SIZES,
  type CapsuleCandidate,
  type CapsuleGap,
  type CapsuleSeason,
  type CapsuleSize,
  capsuleAiSchema,
  COUNTED_SLOTS,
  normalizeCapsule,
  outOfSeason,
  validateCapsule,
} from "@/lib/shopping/capsule-wardrobe";
import { createClient } from "@/lib/supabase/server";
import { COLOR_NAMES } from "@/lib/wardrobe/vocabulary";
import { generateStructured } from "./client";
import { CAPSULE_WARDROBE_PROMPT_VERSION, CAPSULE_WARDROBE_SYSTEM } from "./prompts/capsule-wardrobe";

export const CAPSULE_WARDROBE_FEATURE = "capsule_wardrobe";
/** Höchstens so viele Teile je Bereich gehen an die KI (Favoriten und oft getragene zuerst). */
const PER_SLOT = 45;

export type StoredCapsule = {
  season: CapsuleSeason;
  size: CapsuleSize;
  concept: string;
  palette: { base: string[]; accents: string[] };
  keep: { id: string; role: string }[];
  missing: CapsuleGap[];
  /** Fingerabdrücke: Profil bzw. Schrank geändert → Hinweis „neu erstellen“ */
  profileHash: string;
  wardrobeHash: string;
  promptVersion: string;
  createdAt: string;
};

const hash = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex").slice(0, 32);
export const profileHashOf = (lines: string[]) => hash({ v: CAPSULE_WARDROBE_PROMPT_VERSION, lines });
/** Schrank-Fingerabdruck: welche Teile für diese Saison in Frage kommen. */
export const wardrobeHashOf = (items: { id: string; seasons: string[] }[], season: CapsuleSeason) =>
  hash(items.filter((i) => !outOfSeason(i.seasons, season)).map((i) => i.id).sort());

export async function readCapsules(): Promise<Partial<Record<CapsuleSeason, StoredCapsule>>> {
  const supabase = await createClient();
  const { data } = await supabase.from("analysis_cache").select("cache_key, result").eq("feature", CAPSULE_WARDROBE_FEATURE);
  const out: Partial<Record<CapsuleSeason, StoredCapsule>> = {};
  for (const r of data ?? []) {
    const key = r.cache_key as string;
    const c = r.result as StoredCapsule | null;
    if ((key === "cold" || key === "warm") && c && Array.isArray(c.keep) && Array.isArray(c.missing)) out[key] = c;
  }
  return out;
}

/** Capsule für eine Saison erstellen (Claude Opus, ca. 0,05–0,15 USD) und speichern. */
export async function createCapsule(input: {
  userId: string;
  season: CapsuleSeason;
  size: CapsuleSize;
  items: (CatalogItem & { status: string })[];
  profileLines: string[];
  dislikedColors: string[];
  /** Abteilung laut Stilprofil (null = nicht angegeben → alle Arten) */
  department: "men" | "women" | "all" | null;
}): Promise<StoredCapsule> {
  const { season, size } = input;
  const eligible = input.items.filter((i) => i.status !== "archived" && !outOfSeason(i.seasons, season));
  // Je Bereich begrenzen: Favoriten und oft getragene Teile zuerst
  const bySlot = new Map<string, typeof eligible>();
  for (const it of eligible) bySlot.set(it.slot, [...(bySlot.get(it.slot) ?? []), it]);
  const picked = [...bySlot.values()].flatMap((list) =>
    [...list].sort((a, b) => Number(b.is_favorite) - Number(a.is_favorite) || b.wear_count - a.wear_count).slice(0, PER_SLOT),
  );
  const catalog = buildCatalog(picked);
  const refs = new Map<string, CapsuleCandidate>();
  for (const it of picked) refs.set(catalog.toRef.get(it.id)!, { id: it.id, name: it.name, slot: it.slot, categoryLabel: it.categoryLabel, primary_color: it.primary_color, formality: it.formality, seasons: it.seasons });

  const s = CAPSULE_SIZES[size];
  const guide = COUNTED_SLOTS.map((slot) => {
    const r = s.guide[slot];
    return r ? `${slot}: ${r[0]}–${r[1]}` : null;
  }).filter(Boolean);
  const types = typesFor(input.department).map(([k, v]) => `${k} = ${v.label} (${v.slot})`).join(", ");
  const text = [
    `<saison>${CAPSULE_SEASONS[season].label}</saison>`,
    `<groesse>Ziel etwa ${s.target} Teile (Bereiche ${COUNTED_SLOTS.join(", ")}), Richtwerte: ${guide.join(", ")}. Höchstens ${s.maxMissing} fehlende Teile.</groesse>`,
    `<stilprofil>\n${input.profileLines.join("\n") || "Keine Angaben."}\n</stilprofil>`,
    `<katalog>\n${catalog.text || "Der Schrank ist für diese Saison noch leer."}\n</katalog>`,
    `<erlaubte_arten>\n${types}\n</erlaubte_arten>`,
    `<farben>\n${COLOR_NAMES.join(", ")}\n</farben>`,
  ].join("\n\n");

  const ai = await generateStructured({
    feature: "capsule_wardrobe",
    system: CAPSULE_WARDROBE_SYSTEM,
    schema: capsuleAiSchema,
    maxTokens: 8000,
    effort: "medium",
    content: [{ type: "text", text }],
    validate: (a) => validateCapsule(a, { refs, season, size, dislikedColors: input.dislikedColors }),
  });

  const stored: StoredCapsule = {
    season,
    size,
    ...normalizeCapsule(ai, catalog.toId),
    profileHash: profileHashOf(input.profileLines),
    wardrobeHash: wardrobeHashOf(input.items.filter((i) => i.status !== "archived"), season),
    promptVersion: CAPSULE_WARDROBE_PROMPT_VERSION,
    createdAt: new Date().toISOString(),
  };
  const supabase = await createClient();
  const { error } = await supabase.from("analysis_cache").upsert(
    { user_id: input.userId, feature: CAPSULE_WARDROBE_FEATURE, cache_key: season, result: stored, expires_at: null },
    { onConflict: "user_id,feature,cache_key" },
  );
  if (error) throw new Error(`Capsule konnte nicht gespeichert werden: ${error.message}`);
  return stored;
}
