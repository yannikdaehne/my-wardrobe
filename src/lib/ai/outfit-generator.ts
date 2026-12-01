import "server-only";
import { z } from "zod";
import { getPickerItems } from "@/lib/db/outfits";
import { buildCatalog, limitPerSlot } from "@/lib/outfits/catalog";
import { type GeneratedOutfit, generatorOutputSchema, missingEssentials, prefilter, validateGenerated } from "@/lib/outfits/generator";
import { personalProfileLines, toPersonalProfile } from "@/lib/style/personal";
import { createClient } from "@/lib/supabase/server";
import { FORMALITY, SEASONS, STYLE_KEYS, STYLES } from "@/lib/wardrobe/vocabulary";
import { generateStructured } from "./client";
import { OUTFIT_GENERATOR_SYSTEM } from "./prompts/outfit-generator";

export const generatorRequestSchema = z.object({
  occasion: z.string().trim().max(80).nullable().default(null),
  temperatureC: z.number().int().min(-30).max(45).nullable().default(null),
  weather: z.enum(["dry", "rain", "snow", "wind"]).nullable().default(null),
  styles: z.array(z.enum(STYLE_KEYS)).max(4).default([]),
  formality: z.number().int().min(1).max(5).nullable().default(null),
  preferColors: z.array(z.string().trim().min(1).max(40)).max(6).default([]),
  avoidColors: z.array(z.string().trim().min(1).max(40)).max(6).default([]),
  fixedItemIds: z.array(z.uuid()).max(6).default([]),
  excludedItemIds: z.array(z.uuid()).max(60).default([]),
  prompt: z.string().trim().max(500).nullable().default(null),
  count: z.number().int().min(1).max(5).default(3),
});
export type GeneratorRequest = z.input<typeof generatorRequestSchema>;
type Req = z.output<typeof generatorRequestSchema>;

export type GeneratorResult = {
  outfits: GeneratedOutfit[];
  notes: string | null;
  candidateCount: number;
  /** Warum (ohne KI-Aufruf) kein Outfit möglich ist. */
  blocked: string | null;
};

const WEATHER = { dry: "trocken", rain: "Regen", snow: "Schnee", wind: "windig" } as const;

export async function loadPreferences(toRef: Map<string, string>) {
  const supabase = await createClient();
  const [{ data: style }, { data: learned }, { data: rejected }] = await Promise.all([
    supabase.from("style_preferences").select("*").maybeSingle(),
    supabase.from("learned_preferences").select("statement, weight").eq("is_active", true).order("confidence", { ascending: false }).limit(25),
    supabase.from("outfit_feedback").select("rejected_combinations").eq("reaction", "dislike").order("created_at", { ascending: false }).limit(40),
  ]);
  const lines: string[] = [];
  if (style) {
    const s = style as Record<string, unknown>;
    lines.push(...personalProfileLines(toPersonalProfile(s)));
    const list = (k: string) => ((s[k] as string[] | null) ?? []).join(", ");
    const weights = Object.entries((s.style_weights as Record<string, number>) ?? {})
      .filter(([, w]) => w > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([k, w]) => `${STYLES[k as keyof typeof STYLES] ?? k} (${Math.round(w * 100)} %)`);
    if (weights.length) lines.push(`Bevorzugte Stilrichtungen: ${weights.join(", ")}`);
    if (list("preferred_colors")) lines.push(`Lieblingsfarben: ${list("preferred_colors")}`);
    if (list("disliked_colors")) lines.push(`Unbeliebte Farben (vermeiden): ${list("disliked_colors")}`);
    if (list("preferred_fits")) lines.push(`Bevorzugte Passformen: ${list("preferred_fits")}`);
    if (list("preferred_materials")) lines.push(`Bevorzugte Materialien: ${list("preferred_materials")}`);
    if (s.fit_notes) lines.push(`Passform-Anforderungen: ${String(s.fit_notes).slice(0, 300)}`);
    if (s.general_notes) lines.push(`Notizen des Nutzers: ${String(s.general_notes).slice(0, 600)}`);
  }
  for (const l of learned ?? []) lines.push(`Gelernt: ${l.statement} (${Number(l.weight) >= 0 ? "Vorliebe" : "Abneigung"})`);

  // Abgelehnte Kombinationen (nur, wenn alle Teile im Katalog sind)
  const combos: string[] = [];
  for (const row of rejected ?? []) {
    for (const c of (row.rejected_combinations as { item_ids?: string[] }[]) ?? []) {
      const refs = (c.item_ids ?? []).map((id) => toRef.get(id));
      if (refs.length >= 2 && refs.every(Boolean)) combos.push(refs.join("+"));
    }
  }
  return { profile: lines, rejected: [...new Set(combos)].slice(0, 30) };
}

function describeRequest(req: Req, refs: { fixed: string[]; excluded: string[] }): string {
  const parts: string[] = [];
  parts.push(`Anzahl gewünschter Outfits: ${req.count}`);
  if (req.occasion) parts.push(`Anlass: ${req.occasion}`);
  if (req.temperatureC != null) parts.push(`Temperatur: ${req.temperatureC} °C`);
  if (req.weather) parts.push(`Wetter: ${WEATHER[req.weather]}`);
  if (req.styles.length) parts.push(`Stilrichtung: ${req.styles.map((s) => STYLES[s]).join(", ")}`);
  if (req.formality) parts.push(`Formalität: ${req.formality} (${FORMALITY[req.formality as keyof typeof FORMALITY]})`);
  if (req.preferColors.length) parts.push(`Bevorzugte Farben: ${req.preferColors.join(", ")}`);
  if (req.avoidColors.length) parts.push(`Farben vermeiden: ${req.avoidColors.join(", ")}`);
  if (refs.fixed.length) parts.push(`Fixierte Teile (in jedem Outfit): ${refs.fixed.join(", ")}`);
  if (refs.excluded.length) parts.push(`Ausgeschlossene Teile: ${refs.excluded.join(", ")}`);
  const month = new Date().getMonth();
  const season = month <= 1 || month === 11 ? "winter" : month <= 4 ? "spring" : month <= 7 ? "summer" : "autumn";
  parts.push(`Aktuelle Jahreszeit: ${SEASONS[season]}`);
  return parts.join("\n");
}

export async function generateOutfits(input: GeneratorRequest): Promise<GeneratorResult> {
  const req = generatorRequestSchema.parse(input);
  const all = await getPickerItems({ withImages: false });
  const fixedSet = new Set(req.fixedItemIds);
  const fixedItems = all.filter((i) => fixedSet.has(i.id));
  if (fixedItems.length !== fixedSet.size) {
    return { outfits: [], notes: null, candidateCount: 0, blocked: "Ein fixiertes Teil existiert nicht mehr oder ist archiviert." };
  }

  const candidates = limitPerSlot(prefilter(all, req), 40, fixedSet);
  const blocked = missingEssentials(candidates);
  if (blocked) return { outfits: [], notes: null, candidateCount: candidates.length, blocked };

  const catalog = buildCatalog(candidates);
  const slotOf = new Map(candidates.map((c) => [c.id, c.slot]));
  const prefs = await loadPreferences(catalog.toRef);
  const excludedInCatalog = req.excludedItemIds.filter((id) => catalog.toRef.has(id));
  const refs = {
    fixed: req.fixedItemIds.map((id) => catalog.toRef.get(id)!),
    excluded: excludedInCatalog.map((id) => catalog.toRef.get(id)!),
  };
  const ctx = { toId: catalog.toId, slotOf, fixed: req.fixedItemIds, excluded: req.excludedItemIds };

  const output = await generateStructured({
    feature: "outfit_generation",
    system: OUTFIT_GENERATOR_SYSTEM,
    schema: generatorOutputSchema,
    maxTokens: 6000,
    effort: "medium",
    content: [
      // Stabiler Teil zuerst (Prompt-Caching bei wiederholten Anfragen, z. B. „Teil tauschen“)
      {
        type: "text",
        text: `<kleiderschrank>\n${catalog.text}\n</kleiderschrank>\n\n<stilprofil>\n${prefs.profile.join("\n") || "Noch kein Stilprofil hinterlegt."}\n</stilprofil>${
          prefs.rejected.length ? `\n\n<abgelehnte_kombinationen>\n${prefs.rejected.join("\n")}\n</abgelehnte_kombinationen>` : ""
        }`,
        cache_control: { type: "ephemeral" },
      },
      {
        type: "text",
        text: `<anfrage>\n${describeRequest(req, refs)}${req.prompt ? `\nWunsch des Nutzers (Freitext): ${req.prompt}` : ""}\n</anfrage>`,
      },
    ],
    validate: (data) => {
      const r = validateGenerated(data, ctx);
      if (r.outfits.length === 0 && data.outfits.length > 0) return r.problems.slice(0, 5).join(" ");
      return null;
    },
  });

  const { outfits } = validateGenerated(output, ctx);
  return { outfits: outfits.slice(0, req.count), notes: output.notes, candidateCount: candidates.length, blocked: null };
}
