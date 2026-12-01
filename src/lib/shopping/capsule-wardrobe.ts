import { z } from "zod";
import type { Slot } from "@/lib/outfits/slots";
import { COLOR_NAMES } from "@/lib/wardrobe/vocabulary";
import { TYPE_INFO } from "./capsule";
import { countCombinations, piecesMatch, type WardrobePiece } from "./compatibility";
import type { SeasonKey } from "./season";

/**
 * Capsule Wardrobe: kleine, stimmige Auswahl je Saison mit fester Farbpalette – gebaut aus den besten
 * vorhandenen Teilen, ergänzt um wenige fehlende. Die KI (ai/capsule-wardrobe.ts) wählt aus; hier wird
 * ihre Antwort geprüft (IDs, Saison, Farben, Umfang) und alles Zählbare selbst berechnet (reine Logik, unit-getestet).
 */

export type CapsuleSeason = "cold" | "warm";
export const CAPSULE_SEASONS: Record<CapsuleSeason, { label: string; seasons: SeasonKey[] }> = {
  cold: { label: "Herbst/Winter", seasons: ["autumn", "winter"] },
  warm: { label: "Frühling/Sommer", seasons: ["spring", "summer"] },
};

/** Aktuelle Capsule: Herbst/Winter von September bis Februar, sonst Frühling/Sommer. */
export function currentCapsuleSeason(today = new Date()): CapsuleSeason {
  const m = today.getMonth();
  return m >= 8 || m <= 1 ? "cold" : "warm";
}

export type CapsuleSize = "compact" | "standard" | "large";
type Range = [number, number];
export const CAPSULE_SIZES: Record<CapsuleSize, { label: string; target: number; maxMissing: number; guide: Partial<Record<Slot, Range>> }> = {
  compact: { label: "Kompakt", target: 20, maxMissing: 6, guide: { top: [5, 6], mid_layer: [2, 4], bottom: [4, 5], outerwear: [2, 3], shoes: [3, 4], one_piece: [0, 1] } },
  standard: { label: "Standard", target: 30, maxMissing: 9, guide: { top: [7, 9], mid_layer: [3, 6], bottom: [5, 7], outerwear: [3, 4], shoes: [4, 5], one_piece: [0, 2] } },
  large: { label: "Groß", target: 40, maxMissing: 12, guide: { top: [9, 12], mid_layer: [5, 8], bottom: [7, 9], outerwear: [4, 5], shoes: [5, 6], one_piece: [0, 3] } },
};
/** Diese Bereiche zählen zur Größe; Accessoires (Gürtel, Taschen …) kommen höchstens MAX_EXTRAS dazu. */
export const COUNTED_SLOTS: Slot[] = ["top", "mid_layer", "bottom", "outerwear", "shoes", "one_piece"];
export const MAX_EXTRAS = 5;
const TOLERANCE_UP = 3;
const TOLERANCE_DOWN = 5;

const TYPE_KEYS = Object.keys(TYPE_INFO) as [string, ...string[]];

/** Antwort der KI (Kurz-IDs aus dem Katalog; fehlende Teile nur als Art + Farbe, nie als Produkt). */
export const capsuleAiSchema = z.object({
  concept: z.string(),
  palette: z.object({ base: z.array(z.string()).max(4), accents: z.array(z.string()).max(3) }),
  keep: z.array(z.object({ ref: z.string(), role: z.string() })).max(60),
  missing: z
    .array(
      z.object({
        type: z.enum(TYPE_KEYS),
        label: z.string(),
        color: z.string().nullable(),
        formality: z.number().int().min(1).max(5),
        why: z.string(),
        priority: z.number().int().min(1).max(3),
      }),
    )
    .max(14),
});
export type CapsuleAi = z.infer<typeof capsuleAiSchema>;

export type CapsuleCandidate = WardrobePiece & { name: string };

const lc = (s: string) => s.trim().toLowerCase();
const COLOR_SET = new Map(COLOR_NAMES.map((c) => [lc(c), c]));

/** Liegt ein Teil laut Angabe außerhalb der Saison? (Ohne Angabe gilt es als ganzjährig.) */
export function outOfSeason(seasons: string[], season: CapsuleSeason): boolean {
  return seasons.length > 0 && !seasons.some((s) => (CAPSULE_SEASONS[season].seasons as string[]).includes(s));
}

/** Fachliche Prüfung der KI-Antwort; Fehlermeldung für einen zweiten Versuch oder null. */
export function validateCapsule(
  ai: CapsuleAi,
  ctx: { refs: Map<string, CapsuleCandidate>; season: CapsuleSeason; size: CapsuleSize; dislikedColors: string[] },
): string | null {
  const size = CAPSULE_SIZES[ctx.size];
  const disliked = new Set(ctx.dislikedColors.map(lc));
  const seen = new Set<string>();
  for (const k of ai.keep) {
    const p = ctx.refs.get(k.ref);
    if (!p) return `Unbekannte Kurz-ID „${k.ref}“ – verwende nur IDs aus dem Katalog.`;
    if (seen.has(k.ref)) return `„${k.ref}“ ist doppelt aufgeführt.`;
    seen.add(k.ref);
    if (outOfSeason(p.seasons, ctx.season)) return `„${k.ref}“ (${p.name}) ist laut Angabe nicht für ${CAPSULE_SEASONS[ctx.season].label} gedacht.`;
  }
  const colors = [...ai.palette.base, ...ai.palette.accents, ...ai.missing.map((m) => m.color).filter((c): c is string => !!c)];
  const unknown = colors.find((c) => !COLOR_SET.has(lc(c)));
  if (unknown) return `Farbe „${unknown}“ ist nicht in der Farbliste.`;
  const bad = colors.find((c) => disliked.has(lc(c)));
  if (bad) return `„${bad}“ steht bei den unbeliebten Farben.`;
  if (ai.palette.base.length < 2) return "Die Palette braucht zwei bis vier Grundfarben.";
  if (ai.missing.length > size.maxMissing) return `Höchstens ${size.maxMissing} fehlende Teile.`;

  const slots = [...ai.keep.map((k) => ctx.refs.get(k.ref)!.slot), ...ai.missing.map((m) => TYPE_INFO[m.type].slot)];
  const counted = slots.filter((s) => COUNTED_SLOTS.includes(s)).length;
  const extras = slots.length - counted;
  if (extras > MAX_EXTRAS) return `Höchstens ${MAX_EXTRAS} Accessoires.`;
  if (counted > size.target + TOLERANCE_UP) return `Zu viele Teile (${counted}) – Ziel sind etwa ${size.target}.`;
  const available = [...ctx.refs.values()].filter((p) => COUNTED_SLOTS.includes(p.slot) && !outOfSeason(p.seasons, ctx.season)).length;
  // Kleiner Schrank: Die Capsule darf kleiner bleiben, unpassende Teile dürfen wegfallen (mind. 60 % der möglichen)
  const floor = Math.min(size.target - TOLERANCE_DOWN, Math.ceil(available * 0.6) + ai.missing.length);
  if (counted < floor) return `Zu wenige Teile (${counted}) – Ziel sind etwa ${size.target}.`;
  const n = (list: Slot[]) => slots.filter((s) => list.includes(s)).length;
  if (n(["top", "mid_layer"]) < 3 || n(["bottom"]) < 2 || n(["shoes"]) < 2) return "Jede Capsule braucht mindestens 3 Oberteile, 2 Hosen und 2 Paar Schuhe.";
  return null;
}

/** Fehlendes Teil, wie es gespeichert und angezeigt wird. */
export type CapsuleGap = {
  key: string;
  type: string;
  slot: Slot;
  category: string;
  label: string;
  color: string | null;
  formality: number;
  why: string;
  priority: number;
  /** Beispielbild (KI, eigener Speicher) – nur zur Veranschaulichung */
  image?: string | null;
};

const short = (s: string, max: number) => s.replace(/[\r\n<>]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const canonColor = (c: string | null) => (c ? (COLOR_SET.get(lc(c)) ?? null) : null);

/** Geprüfte KI-Antwort → gespeicherte Form (UUIDs statt Kurz-IDs, Farben normiert, Texte gekürzt). */
export function normalizeCapsule(ai: CapsuleAi, toId: Map<string, string>) {
  return {
    concept: short(ai.concept, 600),
    palette: { base: ai.palette.base.map((c) => canonColor(c)!).filter(Boolean), accents: ai.palette.accents.map((c) => canonColor(c)!).filter(Boolean) },
    keep: ai.keep.map((k) => ({ id: toId.get(k.ref)!, role: short(k.role, 80) })),
    missing: ai.missing
      .map((m, i): CapsuleGap => {
        const info = TYPE_INFO[m.type];
        return { key: `m${i + 1}`, type: m.type, slot: info.slot, category: info.category, label: short(m.label, 80) || info.label, color: canonColor(m.color), formality: m.formality, why: short(m.why, 200), priority: m.priority };
      })
      .sort((a, b) => a.priority - b.priority),
  };
}

const UPPER: Slot[] = ["top", "mid_layer"];
const CAP = 9999;

/** Vollständige Outfits innerhalb einer Auswahl: Oberteil × Hose × Schuhe (paarweise passend) plus Anzug × Schuhe. */
export function countOutfits(pieces: WardrobePiece[]): number {
  const tops = pieces.filter((p) => UPPER.includes(p.slot));
  const bottoms = pieces.filter((p) => p.slot === "bottom");
  const shoes = pieces.filter((p) => p.slot === "shoes");
  let count = 0;
  for (const t of tops)
    for (const b of bottoms) {
      if (!piecesMatch(t, b)) continue;
      for (const s of shoes) if (piecesMatch(t, s) && piecesMatch(b, s) && ++count >= CAP) return CAP;
    }
  for (const o of pieces.filter((p) => p.slot === "one_piece")) for (const s of shoes) if (piecesMatch(o, s)) count++;
  return Math.min(count, CAP);
}

/** Fehlendes Teil als gedachtes Teil (für die Zählung). */
export function gapPiece(g: CapsuleGap, season: CapsuleSeason): WardrobePiece {
  return { id: `gap:${g.key}`, slot: g.slot, categoryLabel: null, primary_color: g.color, formality: g.formality, seasons: CAPSULE_SEASONS[season].seasons };
}

/** Zahlen zur Capsule: Outfits heute, mit allen fehlenden Teilen und je fehlendem Teil. */
export function capsuleStats(have: WardrobePiece[], gaps: CapsuleGap[], season: CapsuleSeason) {
  const virtual = gaps.map((g) => gapPiece(g, season));
  const all = [...have, ...virtual];
  return {
    outfitsNow: countOutfits(have),
    outfitsComplete: countOutfits(all),
    perGap: Object.fromEntries(gaps.map((g, i) => [g.key, countCombinations(virtual[i], all.filter((p) => p.id !== virtual[i].id)).count])) as Record<string, number>,
  };
}

const cleanPrompt = (s: string, max: number) => s.replace(/[\r\n"`<>]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

/** Prompt für ein Beispielbild (reine Funktion, unit-getestet). */
export function exampleImagePrompt(g: Pick<CapsuleGap, "label" | "type" | "color" | "slot">, department: "men" | "women" | null): string {
  const who = department === "women" ? "women's" : department === "men" ? "men's" : "";
  const kind = TYPE_INFO[g.type]?.label ?? "";
  const what = cleanPrompt([g.label, g.color && !g.label.toLowerCase().includes(g.color.toLowerCase()) ? `Farbe ${g.color}` : null].filter(Boolean).join(", "), 140);
  const view = g.slot === "shoes"
    ? "Show one pair of shoes alone, side/three-quarter view, both shoes fully visible."
    : "Show the item alone, front view, neatly laid flat or in invisible ghost-mannequin style, fully visible with even margins.";
  return [
    `Create a realistic, high-quality e-commerce product photo (packshot) of a ${who ? `${who} ` : ""}clothing item described in German as: "${what}"${kind ? ` (type: ${cleanPrompt(kind, 40)})` : ""}.`,
    "Classic, timeless, well-made design without visible brand names or logos.",
    view,
    "No person, no body parts, no mannequin, no hanger, no props.",
    "Pure white (#FFFFFF) background, evenly lit, only a very soft natural shadow, item centered.",
    "No text, captions or watermarks.",
  ].join("\n");
}
