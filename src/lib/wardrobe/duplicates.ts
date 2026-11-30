import { hammingDistance } from "@/lib/images/hash";

export type DuplicateRpcRow = {
  id: string;
  name: string;
  brand: string | null;
  model: string | null;
  primary_color: string | null;
  name_similarity: number;
  url_match: boolean;
  model_match: boolean;
  brand_match: boolean;
  color_match: boolean;
};

export type DuplicateCandidate = {
  id: string;
  name: string;
  brand: string | null;
  score: number;
  reasons: string[];
  thumbnailUrl?: string | null;
};

export const DUPLICATE_THRESHOLD = 0.55;

/**
 * Bewertet mögliche Duplikate nachvollziehbar aus Metadaten und Bildähnlichkeit.
 * Ergebnis 0–1; ab DUPLICATE_THRESHOLD wird gewarnt (Nutzer entscheidet).
 */
export function scoreDuplicates(
  rows: DuplicateRpcRow[],
  imageHashes: { itemId: string; hash: string; color?: string | null }[],
  newHashes: string[],
  /** Hauptfarbe des neuen Teils – ein nur „sehr ähnliches“ Bild zählt nicht, wenn die Farben eindeutig verschieden sind */
  newColor: string | null = null,
): DuplicateCandidate[] {
  const byId = new Map<string, DuplicateCandidate>();
  const add = (id: string, name: string, brand: string | null, score: number, reason: string) => {
    const c = byId.get(id) ?? { id, name, brand, score: 0, reasons: [] };
    c.score = Math.max(c.score, score);
    if (!c.reasons.includes(reason)) c.reasons.push(reason);
    byId.set(id, c);
  };

  for (const r of rows) {
    if (r.url_match) add(r.id, r.name, r.brand, 1, "Gleicher Produktlink");
    if (r.model_match && r.brand_match) add(r.id, r.name, r.brand, 0.9, "Gleiche Marke und Modellnummer");
    else if (r.model_match) add(r.id, r.name, r.brand, 0.7, "Gleiche Modellnummer");
    const meta = r.name_similarity * 0.6 + (r.brand_match ? 0.2 : 0) + (r.color_match ? 0.2 : 0);
    if (meta >= DUPLICATE_THRESHOLD) {
      const parts = ["Ähnlicher Name"];
      if (r.brand_match) parts.push("gleiche Marke");
      if (r.color_match) parts.push("gleiche Farbe");
      add(r.id, r.name, r.brand, Math.round(meta * 100) / 100, parts.join(", "));
    }
  }

  const names = new Map(rows.map((r) => [r.id, r]));
  const norm = (c: string | null | undefined) => (c ? c.trim().toLowerCase() : null);
  for (const { itemId, hash, color } of imageHashes) {
    // Freigestellte Produktfotos auf Weiß ähneln sich im Wahrnehmungs-Hash stark – bei verschiedener Farbe kein Duplikat
    const colorsDiffer = norm(color) != null && norm(newColor) != null && norm(color) !== norm(newColor);
    for (const h of newHashes) {
      const d = hammingDistance(hash, h);
      if (d <= 10 && !(d > 5 && colorsDiffer)) {
        const row = names.get(itemId);
        add(itemId, row?.name ?? "Vorhandenes Teil", row?.brand ?? null, d <= 5 ? 0.9 : 0.65, d <= 5 ? "Nahezu identisches Bild" : "Sehr ähnliches Bild");
      }
    }
  }

  return [...byId.values()].filter((c) => c.score >= DUPLICATE_THRESHOLD).sort((a, b) => b.score - a.score).slice(0, 5);
}
