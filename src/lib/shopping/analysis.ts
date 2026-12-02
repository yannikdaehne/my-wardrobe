import type { Slot } from "@/lib/outfits/slots";
import { countCombinations, NEUTRAL_COLORS, piecesMatch, type WardrobePiece } from "./compatibility";

/**
 * Kleiderschrank-Analyse und Kaufempfehlungen – rein rechnerisch (keine KI, keine Schätzung).
 * Jede Empfehlung ist ein gedachtes Teil (Bereich, Farbe, Formalität), für das gezählt wird,
 * wie viele vollständige Outfits es mit dem vorhandenen Schrank ergäbe.
 */

export type AnalysisPiece = WardrobePiece & { name: string; wear_count: number };

export const CORE_SLOTS: Slot[] = ["top", "mid_layer", "bottom", "shoes", "outerwear"];

export const SLOT_NAMES: Partial<Record<Slot, { one: string; many: string }>> = {
  top: { one: "Oberteil", many: "Oberteile" },
  mid_layer: { one: "Pullover/Strickteil", many: "Pullover & Strick" },
  bottom: { one: "Hose oder Rock", many: "Hosen & Röcke" },
  shoes: { one: "Paar Schuhe", many: "Schuhe" },
  outerwear: { one: "Jacke", many: "Jacken & Mäntel" },
  one_piece: { one: "Anzug oder Kleid", many: "Anzüge & Kleider" },
  belt: { one: "Gürtel", many: "Gürtel" },
};

/** Richtwerte für eine kleine, gut kombinierbare Grundgarderobe. Bewusst niedrig angesetzt. */
export const MIN_PER_SLOT: Partial<Record<Slot, number>> = { top: 5, bottom: 3, shoes: 2, outerwear: 1, mid_layer: 2 };

const SEASON_NAMES: Record<string, string> = { spring: "Frühling", summer: "Sommer", autumn: "Herbst", winter: "Winter" };

export type Gap = { key: string; slot: Slot | null; text: string; severity: "high" | "medium" | "low" };
export type Overlap = { label: string; color: string; ids: string[]; names: string[] };

export type WardrobeAnalysis = {
  total: number;
  bySlot: { slot: Slot; label: string; count: number; min: number | null }[];
  colors: { color: string; count: number; share: number; neutral: boolean }[];
  unknownColor: number;
  neutralShare: number | null;
  formality: { level: number; count: number }[];
  unknownFormality: number;
  /** Anzahl vollständiger Outfits (Oberteil + Hose + Schuhe bzw. Anzug + Schuhe), gedeckelt */
  outfitCount: number;
  outfitCountCapped: boolean;
  /** Vollständige Outfits je Jahreszeit (Teile ohne Jahreszeit zählen überall) */
  outfitsBySeason: { season: string; label: string; count: number }[];
  overlaps: Overlap[];
  gaps: Gap[];
};

const norm = (c: string | null) => (c ? c.trim().toLowerCase() : null);
const OUTFIT_CAP = 5000;

/** Zählt vollständige Grund-Outfits; optional nur Teile einer Jahreszeit. */
export function countOutfits(pieces: WardrobePiece[], season?: string): { count: number; capped: boolean } {
  const inSeason = (p: WardrobePiece) => !season || !p.seasons.length || p.seasons.includes(season);
  const tops = pieces.filter((p) => (p.slot === "top" || p.slot === "mid_layer") && inSeason(p));
  const bottoms = pieces.filter((p) => p.slot === "bottom" && inSeason(p));
  const shoes = pieces.filter((p) => p.slot === "shoes" && inSeason(p));
  const ones = pieces.filter((p) => p.slot === "one_piece" && inSeason(p));
  let count = 0;
  for (const t of tops)
    for (const b of bottoms) {
      if (!piecesMatch(t, b)) continue;
      for (const s of shoes) {
        if (piecesMatch(t, s) && piecesMatch(b, s) && ++count >= OUTFIT_CAP) return { count, capped: true };
      }
    }
  for (const o of ones) for (const s of shoes) if (piecesMatch(o, s) && ++count >= OUTFIT_CAP) return { count, capped: true };
  return { count, capped: false };
}

/** Persönliche Angaben aus dem Stilprofil, die Analyse und Empfehlungen beeinflussen. */
export type AnalysisProfile = {
  /** Formalität, die der Arbeitsalltag verlangt (aus der Kleiderordnung), z. B. 3 */
  workFormality?: number | null;
  /** Name der Kleiderordnung für Texte, z. B. „Business Casual“ */
  workLabel?: string | null;
  preferredColors?: string[];
  dislikedColors?: string[];
};

export function analyzeWardrobe(pieces: AnalysisPiece[], profile: AnalysisProfile = {}): WardrobeAnalysis {
  const total = pieces.length;
  const slotCount = (s: Slot) => pieces.filter((p) => p.slot === s).length;
  const bySlot = [...CORE_SLOTS, "one_piece" as Slot, "belt" as Slot]
    .map((slot) => ({ slot, label: SLOT_NAMES[slot]?.many ?? slot, count: slotCount(slot), min: MIN_PER_SLOT[slot] ?? null }))
    .filter((r) => r.count > 0 || r.min != null);

  // Farben (nur Kernteile – Accessoires verzerren das Bild kaum, werden aber mitgezählt)
  const colorMap = new Map<string, { color: string; count: number }>();
  let unknownColor = 0;
  for (const p of pieces) {
    if (!p.primary_color) {
      unknownColor++;
      continue;
    }
    const key = norm(p.primary_color)!;
    const e = colorMap.get(key) ?? { color: p.primary_color, count: 0 };
    e.count++;
    colorMap.set(key, e);
  }
  const known = total - unknownColor;
  const colors = [...colorMap.values()]
    .map((c) => ({ ...c, share: known ? c.count / known : 0, neutral: NEUTRAL_COLORS.has(norm(c.color)!) }))
    .sort((a, b) => b.count - a.count);
  const neutralShare = known ? colors.filter((c) => c.neutral).reduce((s, c) => s + c.count, 0) / known : null;

  const formality = [1, 2, 3, 4, 5].map((level) => ({ level, count: pieces.filter((p) => p.formality === level).length }));
  const unknownFormality = pieces.filter((p) => p.formality == null).length;

  const all = countOutfits(pieces);
  const outfitsBySeason = Object.entries(SEASON_NAMES).map(([season, label]) => ({ season, label, count: countOutfits(pieces, season).count }));

  // Überschneidungen: mehrere Teile gleicher Kategorie und Farbe
  const groups = new Map<string, AnalysisPiece[]>();
  for (const p of pieces) {
    if (!p.primary_color || !CORE_SLOTS.includes(p.slot)) continue;
    const key = `${p.categoryLabel ?? p.slot}|${norm(p.primary_color)}`;
    groups.set(key, [...(groups.get(key) ?? []), p]);
  }
  const overlaps: Overlap[] = [...groups.values()]
    .filter((g) => g.length >= 3 || (g.length === 2 && g[0].slot !== "top"))
    .map((g) => ({ label: g[0].categoryLabel ?? SLOT_NAMES[g[0].slot]?.many ?? "Teile", color: g[0].primary_color!, ids: g.map((p) => p.id), names: g.map((p) => p.name) }))
    .sort((a, b) => b.ids.length - a.ids.length);

  // Lücken
  const gaps: Gap[] = [];
  for (const r of bySlot) {
    if (r.min == null || r.count >= r.min) continue;
    const name = SLOT_NAMES[r.slot]!;
    gaps.push({
      key: `slot:${r.slot}`,
      slot: r.slot,
      severity: r.count === 0 && ["top", "bottom", "shoes"].includes(r.slot) ? "high" : r.count === 0 ? "medium" : "low",
      text: r.count === 0 ? `Keine ${name.many} erfasst.` : `Nur ${r.count} ${r.count === 1 ? name.one : name.many} – für Abwechslung sind mindestens ${r.min} sinnvoll.`,
    });
  }
  const coreKnown = pieces.filter((p) => ["top", "bottom", "shoes"].includes(p.slot));
  if (coreKnown.length >= 3) {
    for (const s of outfitsBySeason) {
      if (s.count === 0) gaps.push({ key: `season:${s.season}`, slot: null, severity: "medium", text: `Für ${s.label} ergibt sich kein vollständiges Outfit.` });
    }
    const winterOuter = pieces.some((p) => p.slot === "outerwear" && (!p.seasons.length || p.seasons.includes("winter")));
    if (!winterOuter) gaps.push({ key: "winter-outerwear", slot: "outerwear", severity: "medium", text: "Keine Jacke oder kein Mantel für den Winter." });
    // Arbeitsalltag: Gibt es Oberteil, Hose und Schuhe auf dem verlangten Niveau?
    const work = profile.workFormality ?? null;
    let workGap = false;
    if (work != null && work >= 3) {
      const lacking = (["top", "bottom", "shoes"] as Slot[]).filter((slot) => !pieces.some((p) => p.slot === slot && (p.formality ?? 0) >= work));
      if (lacking.length) {
        workGap = true;
        gaps.push({
          key: "work",
          slot: lacking.length === 1 ? lacking[0] : null,
          severity: "medium",
          text: `Für deinen Arbeitsalltag (${profile.workLabel ?? "laut Stilprofil"}) fehlen passende ${lacking.map((s) => SLOT_NAMES[s]!.many).join(", ")}.`,
        });
      }
    }
    const formalOk = (slot: Slot) => pieces.some((p) => p.slot === slot && (p.formality ?? 0) >= 4);
    if (!(workGap && (work ?? 0) >= 4) && pieces.some((p) => (p.formality ?? 0) >= 4) && !(formalOk("shoes") && formalOk("bottom"))) {
      gaps.push({ key: "formal", slot: null, severity: "low", text: "Für formelle Anlässe fehlt eine passende Hose oder passende Schuhe (Formalität 4–5)." });
    }
  }
  if (neutralShare != null && known >= 6 && neutralShare < 0.4) {
    gaps.push({ key: "neutrals", slot: null, severity: "low", text: `Nur ${Math.round(neutralShare * 100)} % neutrale Farben – neutrale Basisteile machen bunte Teile besser kombinierbar.` });
  }

  return {
    total,
    bySlot,
    colors,
    unknownColor,
    neutralShare,
    formality,
    unknownFormality,
    outfitCount: all.count,
    outfitCountCapped: all.capped,
    outfitsBySeason,
    overlaps,
    gaps: gaps.sort((a, b) => ["high", "medium", "low"].indexOf(a.severity) - ["high", "medium", "low"].indexOf(b.severity)),
  };
}

export type Recommendation = {
  key: string;
  slot: Slot;
  color: string;
  formality: number;
  title: string;
  /** Zusätzliche vollständige Outfits (gezählt) bzw. bei Jacken/Accessoires: vorhandene Outfits, die das Teil ergänzt */
  additional: number;
  /** "new": neue Outfits; "complements": ergänzt vorhandene Outfits */
  kind: "new" | "complements";
  method: string;
  examples: string[][];
  /** Bereits vorhandene Teile gleicher Art und Farbe */
  similar: number;
  rationale: string;
  priority: number;
};

const CANDIDATE_COLORS = ["Navy", "Weiß", "Hellblau", "Grau", "Anthrazit", "Schwarz", "Beige", "Camel", "Braun", "Dunkelbraun", "Oliv", "Creme"];
const SLOT_COLORS: Partial<Record<Slot, string[]>> = {
  shoes: ["Braun", "Dunkelbraun", "Schwarz", "Weiß", "Beige"],
  outerwear: ["Navy", "Camel", "Grau", "Oliv", "Schwarz", "Beige"],
};
const FORMALITY_WORD: Record<number, string> = { 1: "sehr leger", 2: "leger", 3: "smart", 4: "formell", 5: "sehr formell" };

/**
 * Empfiehlt Ergänzungen: Für gedachte Teile (Bereich × neutrale Farbe × im Schrank übliche Formalität)
 * wird gezählt, wie viele neue vollständige Outfits sie ermöglichen. Dopplungen werden abgewertet,
 * je Bereich höchstens zwei Vorschläge, insgesamt höchstens `limit`.
 */
export function recommendAdditions(
  pieces: AnalysisPiece[],
  /** dismissed: Schlüssel oder Titel bereits verworfener/übernommener Empfehlungen */
  opts: { limit?: number; dismissed?: Set<string>; profile?: AnalysisProfile } = {},
): Recommendation[] {
  const limit = opts.limit ?? 6;
  const profile = opts.profile ?? {};
  const counts = new Map<number, number>();
  for (const p of pieces) if (p.formality != null) counts.set(p.formality, (counts.get(p.formality) ?? 0) + 1);
  const levels = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([l]) => l).slice(0, 2);
  const work = profile.workFormality ?? null;
  // Das Niveau des Arbeitsalltags immer mitprüfen, auch wenn im Schrank noch wenig davon hängt
  const formalities = [...new Set([...(levels.length ? levels : [work ?? 3]), ...(work != null ? [work] : [])])];
  const disliked = new Set((profile.dislikedColors ?? []).map((c) => norm(c)));
  const liked = new Set((profile.preferredColors ?? []).map((c) => norm(c)));
  const colorsFor = (slot: Slot) => {
    const base = SLOT_COLORS[slot] ?? CANDIDATE_COLORS;
    const extra = (profile.preferredColors ?? []).filter((c) => !base.some((b) => norm(b) === norm(c)));
    return [...base, ...extra].filter((c) => !disliked.has(norm(c)));
  };

  const cands: Recommendation[] = [];
  for (const slot of ["top", "bottom", "shoes", "outerwear", "mid_layer"] as Slot[]) {
    for (const color of colorsFor(slot)) {
      for (const formality of formalities) {
        const key = `${slot}|${color}|${formality}`;
        if (opts.dismissed?.has(key)) continue;
        const cand = { slot, categoryLabel: null, primary_color: color, formality, seasons: [] as string[] };
        const combo = countCombinations(cand, pieces);
        const similar = pieces.filter((p) => p.slot === slot && norm(p.primary_color) === norm(color)).length;
        if (combo.count === 0) continue;
        const name = SLOT_NAMES[slot]!;
        const title = `${slot === "shoes" ? "Schuhe" : name.one} in ${color}, ${FORMALITY_WORD[formality]}`;
        const isLiked = liked.has(norm(color));
        const fitsWork = work != null && formality === work;
        // Persönliche Gewichtung: Lieblingsfarbe und Arbeitsalltag leicht bevorzugen (Zählung bleibt unverändert)
        const effective = (combo.count / (1 + similar)) * (isLiked ? 1.3 : 1) * (fitsWork ? 1.2 : 1);
        const complements = slot === "outerwear";
        const personal = [isLiked ? "In einer deiner Lieblingsfarben." : null, fitsWork && profile.workLabel ? `Passt zu deinem Arbeitsalltag (${profile.workLabel}).` : null].filter(Boolean).join(" ");
        cands.push({
          kind: complements ? "complements" : "new",
          key,
          slot,
          color,
          formality,
          title,
          additional: combo.count,
          method: combo.method,
          examples: combo.examples,
          similar,
          rationale:
            (complements
              ? `Passt zu ${combo.count === 1 ? "1 deiner vorhandenen Outfits" : `${combo.count} deiner vorhandenen Outfits`}.`
              : `Würde ${combo.count === 1 ? "1 neues vollständiges Outfit" : `${combo.count} neue vollständige Outfits`} ermöglichen.`) +
            (similar ? ` Du hast schon ${similar === 1 ? "ein Teil" : `${similar} Teile`} dieser Art in ${color}.` : ` Noch nichts dieser Art in ${color} im Schrank.`) +
            (personal ? ` ${personal}` : ""),
          priority: effective,
        });
      }
    }
  }
  // Fehlende Grundbereiche zuerst: ohne Schuhe/Hosen/Oberteile entstehen gar keine Outfits
  const missing = (["top", "bottom", "shoes"] as Slot[]).filter((s) => !pieces.some((p) => p.slot === s));
  const picked: Recommendation[] = [];
  const perSlot = new Map<Slot, number>();
  const sorted = cands.filter((r) => !opts.dismissed?.has(r.title)).sort((a, b) => b.priority - a.priority || b.additional - a.additional);
  // Erst je Bereich der beste Vorschlag, dann ein zweiter je Bereich – für Abwechslung statt fünfmal „Oberteil“
  for (const maxPerSlot of [1, 2]) {
    for (const r of sorted) {
      if (picked.length >= limit) break;
      if ((perSlot.get(r.slot) ?? 0) >= maxPerSlot || picked.includes(r)) continue;
      if (picked.some((p) => p.slot === r.slot && p.color === r.color)) continue;
      picked.push(r);
      perSlot.set(r.slot, (perSlot.get(r.slot) ?? 0) + 1);
    }
  }
  picked.sort((a, b) => b.priority - a.priority || b.additional - a.additional);
  return picked.map((r, i) => ({ ...r, priority: i + 1 })).concat(
    missing
      .filter((s) => !picked.some((p) => p.slot === s))
      .map((s, i) => ({
        kind: "new" as const,
        key: `missing|${s}`,
        slot: s,
        color: "",
        formality: formalities[0],
        title: `${s === "shoes" ? "Schuhe" : SLOT_NAMES[s]!.one} (neutral)`,
        additional: 0,
        method: "",
        examples: [],
        similar: 0,
        rationale: `Ohne ${SLOT_NAMES[s]!.many} lässt sich noch kein vollständiges Outfit bilden – zählbar wird der Gewinn, sobald die übrigen Bereiche besetzt sind.`,
        priority: picked.length + i + 1,
      }))
      .filter((r) => !opts.dismissed?.has(r.key) && !opts.dismissed?.has(r.title)),
  );
}

/**
 * Schrank-Check: höchstens drei Hinweise, Überschneidungen zusammengefasst
 * (z. B. „keine Jacken“ und „keine Winterjacke“ → einer; Arbeitsalltag vor Mengen-Hinweisen).
 */
export function topGaps(gaps: Gap[], limit = 3): Gap[] {
  const keys = new Set(gaps.map((g) => g.key));
  const out = gaps.filter((g) => {
    if (g.key === "winter-outerwear" && keys.has("slot:outerwear")) return false;
    if (keys.has("work") && g.key.startsWith("slot:") && g.severity === "low") return false;
    return true;
  });
  return out.slice(0, limit);
}

/** Fehlende Angaben, die Analyse und Vorschläge ungenauer machen. */
export function dataQuality(pieces: { primary_color: string | null; formality: number | null; seasons: string[] }[]) {
  return {
    total: pieces.length,
    noColor: pieces.filter((p) => !p.primary_color).length,
    noFormality: pieces.filter((p) => p.formality == null).length,
    noSeason: pieces.filter((p) => !p.seasons.length).length,
  };
}
