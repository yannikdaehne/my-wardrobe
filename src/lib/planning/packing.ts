import type { Slot } from "@/lib/outfits/slots";
import { NEUTRAL_COLORS, piecesMatch } from "@/lib/shopping/compatibility";

/**
 * Packliste für eine Reise – rein rechnerisch (keine KI, keine Kosten):
 * 1. Mengen je Bereich aus Reisedauer, Wäsche-Möglichkeit, Handgepäck, Temperaturen und Anlässen.
 * 2. Auswahl verfügbarer Teile, die zum Wetter passen und sich möglichst gut untereinander kombinieren lassen
 *    (Kapselgarderobe: wenige Teile, viele Outfits). Fehlt etwas im Schrank, wird es als Hinweis notiert – nicht erfunden.
 */

export type PackPiece = {
  id: string;
  name: string;
  slot: Slot;
  categoryLabel: string | null;
  primary_color: string | null;
  formality: number | null;
  seasons: string[];
  temp_min_c: number | null;
  temp_max_c: number | null;
  status: string;
  is_favorite: boolean;
  wear_count: number;
};

export type TripInput = {
  days: number;
  /** Erwartete Tiefst-/Höchsttemperatur am Reiseziel (gefühlt); null = unbekannt */
  tempMin: number | null;
  tempMax: number | null;
  seasons: string[];
  laundry: boolean;
  carryOnOnly: boolean;
  formalOccasion: boolean;
  activities: string[];
  wet: boolean;
};

export type Quantities = Partial<Record<Slot, number>> & { underwear: number; socks: number };

export type PackingPlan = {
  quantities: Quantities;
  items: { id: string; slot: Slot; reason: string }[];
  /** Freie Einträge (nicht im Schrank erfasst oder allgemeine Hinweise) */
  custom: { label: string; quantity: number }[];
  /** Fehlende Teile im Vergleich zu den Mengen */
  missing: { slot: Slot; needed: number; found: number }[];
  /** Vollständige Outfits aus den eingepackten Teilen */
  outfits: number;
};

export const SLOT_LABEL: Partial<Record<Slot, string>> = {
  top: "Oberteile", mid_layer: "Pullover/Strick", bottom: "Hosen", shoes: "Schuhe", outerwear: "Jacke/Mantel", one_piece: "Anzug", belt: "Gürtel",
};

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/** Wie viel wovon? Werte sind bewusst knapp (Kapsel) und nachvollziehbar. */
export function packingQuantities(t: TripInput): Quantities {
  const days = clamp(Math.round(t.days), 1, 60);
  const cycle = t.laundry ? Math.min(days, 7) : days;
  const cold = t.tempMin != null ? t.tempMin <= 12 : t.seasons.some((s) => s === "winter" || s === "autumn");
  const cool = t.tempMin != null ? t.tempMin <= 17 : !t.seasons.includes("summer");
  const carry = t.carryOnOnly;
  const q: Quantities = {
    underwear: clamp(cycle + 1, 1, carry ? 6 : 10),
    socks: clamp(cycle + 1, 1, carry ? 6 : 10),
    top: clamp(Math.ceil(cycle * 0.8), 2, carry ? 5 : 8),
    bottom: clamp(Math.ceil(cycle / 3), 1, carry ? 2 : 4),
    shoes: carry ? 1 : clamp(1 + (days >= 4 ? 1 : 0), 1, 2),
  };
  if (cool) q.mid_layer = clamp(Math.ceil(cycle / 4), 1, carry ? 1 : 3);
  if (cold || t.wet) q.outerwear = 1;
  if (t.formalOccasion) {
    q.one_piece = 1;
    q.shoes = (q.shoes ?? 1) + (carry ? 0 : 1);
  }
  if (q.bottom && q.bottom >= 2) q.belt = 1;
  return q;
}

function fitsTrip(p: PackPiece, t: TripInput): boolean {
  if (p.status !== "available") return false;
  // Teil erst ab höheren Temperaturen gedacht (z. B. Shorts ab 20 °C), am Ziel wird es nicht so warm
  if (t.tempMax != null && p.temp_min_c != null && p.temp_min_c > t.tempMax + 3) return false;
  // Teil nur für Kälte gedacht (z. B. Wintermantel bis 12 °C), am Ziel ist es deutlich wärmer
  if (t.tempMin != null && p.temp_max_c != null && p.temp_max_c < t.tempMin - 3) return false;
  // Jahreszeit nur, wenn kein Wetter bekannt ist oder das Teil keinen Temperaturbereich hat – sonst entscheidet die Temperatur
  const tempKnown = t.tempMin != null && t.tempMax != null && (p.temp_min_c != null || p.temp_max_c != null);
  if (!tempKnown && p.seasons.length && t.seasons.length && !p.seasons.some((s) => t.seasons.includes(s))) return false;
  return true;
}

function baseScore(p: PackPiece): number {
  const neutral = p.primary_color && NEUTRAL_COLORS.has(p.primary_color.trim().toLowerCase()) ? 10 : 0;
  return neutral + (p.is_favorite ? 6 : 0) + Math.min(p.wear_count, 20) * 0.3;
}

/** Wählt Teile so, dass sie möglichst gut zu den bereits gewählten passen (gierig, nachvollziehbar). */
export function planPacking(t: TripInput, wardrobe: PackPiece[]): PackingPlan {
  const quantities = packingQuantities(t);
  const pool = wardrobe.filter((p) => fitsTrip(p, t));
  const chosen: PackPiece[] = [];
  const items: PackingPlan["items"] = [];
  const missing: PackingPlan["missing"] = [];

  const pick = (slot: Slot, count: number, filter: (p: PackPiece) => boolean = () => true, reason = "") => {
    const candidates = pool.filter((p) => p.slot === slot && !chosen.includes(p) && filter(p));
    let found = 0;
    for (let i = 0; i < count; i++) {
      const ranked = candidates
        .filter((p) => !chosen.includes(p))
        .map((p) => ({ p, score: baseScore(p) + chosen.filter((c) => c.slot !== slot && piecesMatch(p, c)).length * 8 }))
        .sort((a, b) => b.score - a.score || a.p.id.localeCompare(b.p.id));
      const best = ranked[0]?.p;
      if (!best) break;
      chosen.push(best);
      found++;
      const partners = chosen.filter((c) => c !== best && c.slot !== slot && piecesMatch(best, c)).length;
      items.push({ id: best.id, slot, reason: reason || (partners ? `Kombinierbar mit ${partners} weiteren eingepackten Teil${partners === 1 ? "" : "en"}` : "Passt zum Wetter") });
    }
    if (found < count) missing.push({ slot, needed: count, found });
  };

  // Reihenfolge: Hosen und Schuhe zuerst (wenige, prägen die Farbbasis), dann Oberteile dazu passend
  if (quantities.one_piece) pick("one_piece", quantities.one_piece, () => true, "Für den formellen Anlass");
  pick("bottom", quantities.bottom ?? 1);
  if (quantities.one_piece) {
    const formal = pool.find((p) => p.slot === "shoes" && (p.formality ?? 0) >= 4 && !chosen.includes(p));
    if (formal) {
      chosen.push(formal);
      items.push({ id: formal.id, slot: "shoes", reason: "Formelle Schuhe für den Anlass" });
      quantities.shoes = Math.max(1, (quantities.shoes ?? 1) - 1);
    }
  }
  pick("shoes", quantities.shoes ?? 1);
  pick("top", quantities.top ?? 2);
  if (quantities.mid_layer) pick("mid_layer", quantities.mid_layer);
  if (quantities.outerwear) pick("outerwear", 1, () => true, t.wet ? "Für Regen/Kälte" : "Für kühle Tage");
  if (quantities.belt) pick("belt", 1, () => true, "Passend zu den Hosen");

  const custom: PackingPlan["custom"] = [
    { label: "Unterwäsche", quantity: quantities.underwear },
    { label: "Socken", quantity: quantities.socks },
  ];
  const acts = t.activities.map((a) => a.toLowerCase());
  if (acts.some((a) => /strand|baden|schwimm|pool/.test(a))) custom.push({ label: "Badehose", quantity: 1 });
  if (acts.some((a) => /sport|lauf|joggen|fitness|gym/.test(a))) custom.push({ label: "Sportkleidung und -schuhe", quantity: 1 });
  if (acts.some((a) => /wander|berg|hike/.test(a))) custom.push({ label: "Wanderschuhe und Funktionskleidung", quantity: 1 });
  if (t.wet) custom.push({ label: "Regenschirm", quantity: 1 });

  return { quantities, items, custom, missing: missing.filter((m) => m.slot !== "belt"), outfits: countPackedOutfits(chosen) };
}

/** Vollständige Outfits (Oberteil + Hose + Schuhe bzw. Anzug + Schuhe) aus eingepackten Teilen. */
export function countPackedOutfits(pieces: Pick<PackPiece, "slot" | "primary_color" | "formality" | "seasons">[]): number {
  const tops = pieces.filter((p) => p.slot === "top" || p.slot === "mid_layer");
  const bottoms = pieces.filter((p) => p.slot === "bottom");
  const shoes = pieces.filter((p) => p.slot === "shoes");
  let n = 0;
  for (const tp of tops) for (const b of bottoms) if (piecesMatch(tp, b)) for (const s of shoes) if (piecesMatch(tp, s) && piecesMatch(b, s)) n++;
  for (const o of pieces.filter((p) => p.slot === "one_piece")) for (const s of shoes) if (piecesMatch(o, s)) n++;
  return n;
}
