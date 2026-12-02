import { SLOTS } from "@/lib/wardrobe/vocabulary";

/**
 * Outfit-Slots: Zuordnung von Kleidungsstücken zu Positionen im Outfit und
 * fachliche Prüfung, ob ein Outfit vollständig und tragbar ist.
 * Reine Funktionen ohne Datenbankzugriff (unit-getestet).
 */

export type Slot = keyof typeof SLOTS;
export const SLOT_KEYS = Object.keys(SLOTS) as Slot[];

/** Darstellungs- und Sortierreihenfolge (von außen nach innen, von oben nach unten). */
export const SLOT_ORDER: Slot[] = [
  "outerwear", "one_piece", "mid_layer", "top", "bottom", "belt", "shoes", "socks",
  "watch", "bag", "accessory", "underwear", "other",
];

/** Höchstzahl je Slot; nicht aufgeführte Slots sind auf 3 begrenzt. */
export const SLOT_MAX: Partial<Record<Slot, number>> = {
  top: 2, // z. B. T-Shirt unter Hemd
  mid_layer: 1,
  bottom: 1,
  outerwear: 1,
  shoes: 1,
  belt: 1,
  watch: 1,
  one_piece: 1,
  socks: 1,
  bag: 1,
  underwear: 1,
};

export const MAX_OUTFIT_ITEMS = 12;

export function isSlot(v: unknown): v is Slot {
  return typeof v === "string" && (SLOT_KEYS as string[]).includes(v);
}

/** Slot eines Teils: Unterkategorie vor Hauptkategorie, sonst „other“. */
export function resolveSlot(subcategorySlot: string | null | undefined, categorySlot: string | null | undefined): Slot {
  if (isSlot(subcategorySlot)) return subcategorySlot;
  if (isSlot(categorySlot)) return categorySlot;
  return "other";
}

export type SlotCheck = { complete: boolean; problems: string[] };

/**
 * Prüft ein Outfit auf Vollständigkeit:
 * - Oberkörper (Oberteil oder Zwischenschicht) und Hose – oder ein Anzug/Einteiler
 * - Schuhe
 * - keine überzähligen Teile je Slot, kein Teil doppelt
 */
export function checkOutfit(entries: { itemId: string; slot: Slot }[]): SlotCheck {
  const problems: string[] = [];
  const count = (s: Slot) => entries.filter((e) => e.slot === s).length;
  const ids = entries.map((e) => e.itemId);

  if (entries.length === 0) return { complete: false, problems: ["Das Outfit enthält keine Teile."] };
  if (new Set(ids).size !== ids.length) problems.push("Ein Teil ist mehrfach enthalten.");
  if (entries.length > MAX_OUTFIT_ITEMS) problems.push(`Höchstens ${MAX_OUTFIT_ITEMS} Teile pro Outfit.`);

  const hasOnePiece = count("one_piece") > 0;
  const hasUpper = count("top") + count("mid_layer") > 0;
  if (!hasOnePiece && !hasUpper) problems.push("Es fehlt ein Oberteil.");
  if (!hasOnePiece && count("bottom") === 0) problems.push("Es fehlt eine Hose oder ein Rock (oder ein Anzug, Kleid oder Einteiler).");
  if (count("shoes") === 0) problems.push("Es fehlen Schuhe.");

  for (const slot of SLOT_KEYS) {
    const max = SLOT_MAX[slot] ?? 3;
    if (count(slot) > max) problems.push(`Zu viele Teile im Bereich „${SLOTS[slot]}“ (höchstens ${max}).`);
  }
  return { complete: problems.length === 0, problems };
}

export function sortBySlot<T extends { slot: Slot; position?: number }>(entries: T[]): T[] {
  return [...entries].sort(
    (a, b) => SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot) || (a.position ?? 0) - (b.position ?? 0),
  );
}
