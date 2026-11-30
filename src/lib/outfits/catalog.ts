import { SEASONS, STYLES } from "@/lib/wardrobe/vocabulary";
import type { Slot } from "./slots";

/**
 * Kompakter Kleiderschrank-Katalog für KI-Prompts: eine Zeile pro Teil mit
 * Kurz-ID (i1, i2 …). Die KI sieht keine UUIDs; Antworten werden serverseitig
 * über die Zuordnung zurückübersetzt – erfundene IDs fallen so sofort auf.
 */

export type CatalogItem = {
  id: string;
  name: string;
  brand: string | null;
  slot: Slot;
  categoryLabel: string | null;
  primary_color: string | null;
  color_shade: string | null;
  secondary_colors: string[];
  pattern: string | null;
  materials: string[];
  fit: string | null;
  styles: string[];
  formality: number | null;
  occasions: string[];
  seasons: string[];
  temp_min_c: number | null;
  temp_max_c: number | null;
  is_favorite: boolean;
  wear_count: number;
  last_worn_on: string | null;
};

export type Catalog = {
  text: string;
  /** Kurz-ID → UUID */
  toId: Map<string, string>;
  /** UUID → Kurz-ID */
  toRef: Map<string, string>;
};

const clean = (v: string | null | undefined, max = 60) =>
  v ? v.replace(/[\r\n|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";

export function catalogLine(ref: string, it: CatalogItem): string {
  const parts = [
    ref,
    `slot=${it.slot}`,
    clean(it.categoryLabel) || "ohne Kategorie",
    clean(it.name, 80),
  ];
  if (it.brand) parts.push(`Marke ${clean(it.brand)}`);
  const color = [it.primary_color, it.color_shade && `(${it.color_shade})`].filter(Boolean).join(" ");
  if (color) parts.push(`Farbe ${clean(color)}`);
  if (it.secondary_colors.length) parts.push(`weitere Farben ${it.secondary_colors.map((c) => clean(c)).join("/")}`);
  if (it.pattern) parts.push(`Muster ${clean(it.pattern)}`);
  if (it.materials.length) parts.push(`Material ${it.materials.map((m) => clean(m)).join("/")}`);
  if (it.fit) parts.push(`Passform ${clean(it.fit)}`);
  if (it.styles.length) parts.push(`Stil ${it.styles.map((s) => STYLES[s as keyof typeof STYLES] ?? clean(s)).join("/")}`);
  if (it.formality) parts.push(`Formalität ${it.formality}/5`);
  if (it.seasons.length) parts.push(`Saison ${it.seasons.map((s) => SEASONS[s as keyof typeof SEASONS] ?? s).join("/")}`);
  if (it.temp_min_c != null || it.temp_max_c != null) parts.push(`${it.temp_min_c ?? "?"}–${it.temp_max_c ?? "?"} °C`);
  if (it.occasions.length) parts.push(`Anlässe ${it.occasions.map((o) => clean(o)).join("/")}`);
  if (it.is_favorite) parts.push("Favorit");
  parts.push(it.wear_count > 0 ? `${it.wear_count}× getragen` : "noch nie getragen");
  return parts.join(" | ");
}

export function buildCatalog(items: CatalogItem[]): Catalog {
  const toId = new Map<string, string>();
  const toRef = new Map<string, string>();
  const lines = items.map((it, i) => {
    const ref = `i${i + 1}`;
    toId.set(ref, it.id);
    toRef.set(it.id, ref);
    return catalogLine(ref, it);
  });
  return { text: lines.join("\n"), toId, toRef };
}

/**
 * Begrenzt die Kandidaten je Slot, damit auch große Kleiderschränke in den
 * Kontext passen. Priorität: fixierte Teile, Favoriten, selten getragene.
 */
export function limitPerSlot<T extends CatalogItem>(items: T[], perSlot: number, keep: Set<string> = new Set()): T[] {
  const bySlot = new Map<Slot, T[]>();
  for (const it of items) bySlot.set(it.slot, [...(bySlot.get(it.slot) ?? []), it]);
  const out: T[] = [];
  for (const list of bySlot.values()) {
    const sorted = [...list].sort(
      (a, b) =>
        Number(keep.has(b.id)) - Number(keep.has(a.id)) ||
        Number(b.is_favorite) - Number(a.is_favorite) ||
        a.wear_count - b.wear_count,
    );
    out.push(...sorted.slice(0, Math.max(perSlot, sorted.filter((s) => keep.has(s.id)).length)));
  }
  return out;
}

/** Passt ein Teil zur Zieltemperatur? Unbekannte Bereiche gelten als passend (nicht ausschließen, was wir nicht wissen). */
export function fitsTemperature(it: Pick<CatalogItem, "temp_min_c" | "temp_max_c">, tempC: number | null | undefined): boolean {
  if (tempC == null) return true;
  if (it.temp_min_c != null && tempC < it.temp_min_c - 3) return false;
  if (it.temp_max_c != null && tempC > it.temp_max_c + 3) return false;
  return true;
}
