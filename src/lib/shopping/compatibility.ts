import type { Slot } from "@/lib/outfits/slots";

/**
 * Kompatibilität eines möglichen Neukaufs mit dem vorhandenen Kleiderschrank.
 * Rein rechnerisch und nachvollziehbar (keine KI, keine Schätzung):
 *  - Welche vorhandenen Teile passen (Farbe, Formalität, Jahreszeit)?
 *  - Wie viele vollständige Outfits (Oberteil + Hose + Schuhe bzw. Einteiler + Schuhe) werden damit möglich?
 *  - Wie viele sehr ähnliche Teile gibt es schon (Dopplung)?
 * Unbekannte Angaben schränken nichts ein, werden aber als Unsicherheit ausgewiesen.
 */

export type WardrobePiece = {
  id: string;
  slot: Slot;
  categoryLabel: string | null;
  primary_color: string | null;
  formality: number | null;
  seasons: string[];
};

export type Candidate = Omit<WardrobePiece, "id">;

export type CompatibilityResult = {
  /** 0–100 oder null, wenn das Teil nicht bewertet werden kann (z. B. Kategorie unbekannt) */
  score: number | null;
  /** Anzahl neuer vollständiger Outfits (gezählt, nicht geschätzt); null = nicht berechenbar */
  combinations: number | null;
  method: string;
  /** Direkt kombinierbare Teile je Bereich */
  partnersBySlot: Partial<Record<Slot, number>>;
  /** IDs direkt kombinierbarer Teile (höchstens 24) */
  matchingIds: string[];
  /** Sehr ähnliche vorhandene Teile (gleiche Kategorie und Farbe) */
  similarIds: string[];
  /** Bis zu drei Beispiel-Outfits aus vorhandenen Teilen (IDs ohne das neue Teil) */
  examples: string[][];
  /** Punkte je Bestandteil der Bewertung */
  parts: { label: string; points: number; max: number }[];
  /** Verständliche Begründungen */
  reasons: string[];
  /** Fehlende Angaben, die die Aussagekraft mindern */
  unknown: string[];
};

/** Farben, die sich mit fast allem kombinieren lassen. */
export const NEUTRAL_COLORS = new Set(
  ["Schwarz", "Anthrazit", "Grau", "Hellgrau", "Weiß", "Creme", "Beige", "Sand", "Camel", "Braun", "Dunkelbraun", "Khaki", "Oliv", "Navy", "Silber"].map((c) => c.toLowerCase()),
);
/** Farbfamilien, deren Mitglieder untereinander harmonieren (Ton-in-Ton). */
const COLOR_FAMILIES = [
  ["blau", "hellblau", "petrol", "navy"],
  ["bordeaux", "rot", "rosa"],
  ["grün", "oliv", "khaki", "petrol"],
  ["gelb", "orange", "camel", "gold"],
];

const norm = (c: string | null) => (c ? c.trim().toLowerCase() : null);

export function colorsMatch(a: string | null, b: string | null): boolean {
  const x = norm(a);
  const y = norm(b);
  if (!x || !y) return true;
  if (x === y) return x !== "mehrfarbig";
  if (NEUTRAL_COLORS.has(x) || NEUTRAL_COLORS.has(y)) return true;
  return COLOR_FAMILIES.some((f) => f.includes(x) && f.includes(y));
}

export function formalityMatch(a: number | null, b: number | null): boolean {
  return a == null || b == null || Math.abs(a - b) <= 1;
}

export function seasonsMatch(a: string[], b: string[]): boolean {
  return !a.length || !b.length || a.some((s) => b.includes(s));
}

type Matchable = Pick<Candidate, "primary_color" | "formality" | "seasons">;

export function piecesMatch(a: Matchable, b: Matchable): boolean {
  return colorsMatch(a.primary_color, b.primary_color) && formalityMatch(a.formality, b.formality) && seasonsMatch(a.seasons, b.seasons);
}

const UPPER: Slot[] = ["top", "mid_layer"];
const CORE: Slot[] = ["top", "mid_layer", "bottom", "shoes", "one_piece"];
const MAX_COUNT = 9999;
const MAX_LOOPS = 400_000;

/** Zählt vollständige Outfits, die das neue Teil enthalten (Kernteile; Jacken/Accessoires ergänzen bestehende Outfits). */
export function countCombinations(c: Candidate, pieces: WardrobePiece[]): { count: number; examples: string[][]; method: string } {
  const by = (slots: Slot[]) => pieces.filter((p) => slots.includes(p.slot));
  const ok = (p: WardrobePiece) => piecesMatch(c, p);
  const tops = by(UPPER);
  const bottoms = by(["bottom"]);
  const shoes = by(["shoes"]);
  const onePieces = by(["one_piece"]);
  const examples: string[][] = [];
  let count = 0;
  let loops = 0;
  const add = (ids: string[]) => {
    count++;
    if (examples.length < 3) examples.push(ids);
  };

  switch (c.slot) {
    case "top":
    case "mid_layer":
      for (const b of bottoms.filter(ok)) for (const s of shoes.filter(ok)) if (loops++ < MAX_LOOPS && piecesMatch(b, s)) add([b.id, s.id]);
      return { count: Math.min(count, MAX_COUNT), examples, method: "Hosen × Schuhe, die zum neuen Oberteil und zueinander passen" };
    case "bottom":
      for (const t of tops.filter(ok)) for (const s of shoes.filter(ok)) if (loops++ < MAX_LOOPS && piecesMatch(t, s)) add([t.id, s.id]);
      return { count: Math.min(count, MAX_COUNT), examples, method: "Oberteile × Schuhe, die zur neuen Hose und zueinander passen" };
    case "shoes":
      for (const t of tops.filter(ok)) for (const b of bottoms.filter(ok)) if (loops++ < MAX_LOOPS && piecesMatch(t, b)) add([t.id, b.id]);
      for (const o of onePieces.filter(ok)) add([o.id]);
      return { count: Math.min(count, MAX_COUNT), examples, method: "Oberteile × Hosen (bzw. Anzüge), die zu den neuen Schuhen und zueinander passen" };
    case "one_piece":
      for (const s of shoes.filter(ok)) add([s.id]);
      return { count, examples, method: "Schuhe, die zum neuen Anzug/Einteiler passen" };
    default: {
      // Ergänzende Teile (Jacke, Gürtel, Uhr …): bestehende Grund-Outfits, zu denen das Teil passt
      const okTops = tops.filter(ok);
      const okBottoms = bottoms.filter(ok);
      const okShoes = shoes.filter(ok);
      outer: for (const t of okTops)
        for (const b of okBottoms) {
          if (!piecesMatch(t, b)) continue;
          for (const s of okShoes) {
            if (loops++ >= MAX_LOOPS) break outer;
            if (piecesMatch(t, s) && piecesMatch(b, s)) add([t.id, b.id, s.id]);
          }
        }
      return { count: Math.min(count, MAX_COUNT), examples, method: "Vorhandene Grund-Outfits (Oberteil + Hose + Schuhe), die das neue Teil ergänzen kann" };
    }
  }
}

const SLOT_LABEL: Partial<Record<Slot, string>> = {
  top: "Oberteile", mid_layer: "Pullover/Strick", bottom: "Hosen", shoes: "Schuhe", outerwear: "Jacken", one_piece: "Anzüge", belt: "Gürtel",
};

/** Bewertet ein mögliches neues Teil gegen den Kleiderschrank. */
export function assessCompatibility(c: Candidate, wardrobe: WardrobePiece[]): CompatibilityResult {
  const unknown: string[] = [];
  if (!c.primary_color) unknown.push("Farbe");
  if (c.formality == null) unknown.push("Formalität");
  if (!c.seasons.length) unknown.push("Jahreszeit");

  if (c.slot === "other" || c.slot === "underwear" || c.slot === "socks") {
    return {
      score: null, combinations: null, method: "", partnersBySlot: {}, matchingIds: [], similarIds: [], examples: [], parts: [],
      reasons: [c.slot === "other" ? "Ohne Kategorie lässt sich nicht berechnen, womit das Teil kombinierbar ist." : "Für diese Art von Teil wird keine Kombinationsbewertung berechnet."],
      unknown: c.slot === "other" ? ["Kategorie", ...unknown] : unknown,
    };
  }

  const partners = wardrobe.filter((p) => CORE.includes(p.slot) && p.slot !== c.slot && !(UPPER.includes(c.slot) && UPPER.includes(p.slot)) && piecesMatch(c, p));
  const partnersBySlot: Partial<Record<Slot, number>> = {};
  for (const p of partners) partnersBySlot[p.slot] = (partnersBySlot[p.slot] ?? 0) + 1;

  const similarIds = wardrobe
    .filter((p) => p.slot === c.slot && (c.categoryLabel == null || p.categoryLabel === c.categoryLabel) && c.primary_color != null && norm(p.primary_color) === norm(c.primary_color))
    .map((p) => p.id);
  const sameSlot = wardrobe.filter((p) => p.slot === c.slot).length;

  const combo = countCombinations(c, wardrobe);
  const comboPoints = Math.round(65 * Math.sqrt(Math.min(combo.count, 30) / 30));
  const uniquePoints = similarIds.length === 0 ? 35 : similarIds.length === 1 ? 20 : similarIds.length === 2 ? 8 : 0;
  const score = Math.max(0, Math.min(100, comboPoints + uniquePoints));

  const reasons: string[] = [];
  if (combo.count === 0) reasons.push("Mit deinen vorhandenen Teilen ergibt sich noch kein vollständiges Outfit.");
  else reasons.push(`Ergibt ${combo.count === 1 ? "1 vollständiges Outfit" : `${combo.count} vollständige Outfits`} mit Teilen, die du schon hast.`);
  const partnerText = Object.entries(partnersBySlot)
    .map(([s, n]) => `${n} ${SLOT_LABEL[s as Slot] ?? s}`)
    .join(", ");
  if (partnerText) reasons.push(`Passt zu ${partnerText}.`);
  if (similarIds.length) reasons.push(`Du hast bereits ${similarIds.length === 1 ? "ein sehr ähnliches Teil" : `${similarIds.length} sehr ähnliche Teile`} (gleiche Kategorie und Farbe).`);
  else if (sameSlot === 0) reasons.push(`Schließt eine Lücke: Bisher hast du keine ${SLOT_LABEL[c.slot] ?? "Teile dieser Art"}.`);
  else reasons.push("Nichts sehr Ähnliches im Schrank – keine Dopplung.");
  if (unknown.length) reasons.push(`Unbekannt: ${unknown.join(", ")} – diese Angaben schränken die Berechnung nicht ein, die Bewertung ist daher weniger sicher.`);

  return {
    score,
    combinations: combo.count,
    method: combo.method,
    partnersBySlot,
    matchingIds: partners.slice(0, 24).map((p) => p.id),
    similarIds,
    examples: combo.examples,
    parts: [
      { label: "Kombinierbarkeit", points: comboPoints, max: 65 },
      { label: "Keine Dopplung", points: uniquePoints, max: 35 },
    ],
    reasons,
    unknown,
  };
}

/** Kurzeinordnung für die Anzeige. */
export function scoreLabel(score: number | null): string {
  if (score == null) return "Nicht bewertbar";
  if (score >= 75) return "Sehr gute Ergänzung";
  if (score >= 50) return "Gute Ergänzung";
  if (score >= 25) return "Eingeschränkt kombinierbar";
  return "Passt kaum zum Schrank";
}

export type Verdict = "buy" | "consider" | "skip" | "unknown";
export const VERDICT_LABEL: Record<Verdict, string> = { buy: "Kaufen", consider: "Überlegen", skip: "Eher nicht", unknown: "Nicht bewertbar" };

/**
 * Klares Urteil statt Punktzahl: aus Kombinierbarkeit, Dopplungen und (falls bekannt) freiem Budget.
 * Unbekannter Preis oder unbekanntes Budget fließen nicht ein (nie als 0 gewertet).
 */
export function purchaseVerdict(
  a: Pick<CompatibilityResult, "score" | "combinations" | "similarIds">,
  money: { price: number | null; budgetLeft: number | null } = { price: null, budgetLeft: null },
): { verdict: Verdict; reasons: string[] } {
  if (a.score == null || a.combinations == null) return { verdict: "unknown", reasons: ["Ohne Kategorie lässt sich nicht berechnen, womit das Teil kombinierbar ist."] };
  const reasons: string[] = [];
  const n = a.combinations;
  reasons.push(n === 0 ? "Ergibt mit deinem Schrank noch kein vollständiges Outfit" : `Ergibt ${n === 1 ? "1 neues Outfit" : `${n} neue Outfits`}`);
  const similar = a.similarIds.length;
  reasons.push(similar === 0 ? "Nichts sehr Ähnliches im Schrank" : `Du hast schon ${similar === 1 ? "ein sehr ähnliches Teil" : `${similar} sehr ähnliche Teile`}`);

  let verdict: Verdict = similar >= 2 || a.score < 30 ? "skip" : a.score >= 60 && similar === 0 ? "buy" : "consider";
  if (money.price != null && money.budgetLeft != null) {
    const eur = (v: number) => `${Math.round(v)} €`;
    if (money.price > money.budgetLeft) {
      reasons.push(`${eur(money.price)} übersteigt dein freies Budget (${eur(Math.max(0, money.budgetLeft))})`);
      if (verdict === "buy") verdict = "consider";
    } else reasons.push(`${eur(money.price)} passt ins Budget`);
  }
  return { verdict, reasons: reasons.slice(0, 3) };
}
