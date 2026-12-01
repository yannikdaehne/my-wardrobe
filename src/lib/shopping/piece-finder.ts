import type { Slot } from "@/lib/outfits/slots";
import type { SizeField } from "@/lib/style/schema";
import { TYPE_INFO } from "./capsule";
import type { ShopProduct } from "./outfit-shop";
import { sizeFieldFor } from "./stock";

/**
 * „Passendes Teil finden“: Art wählen (z. B. Schuhe oder genauer Loafer), optional Beschreibung
 * und Budget → konkrete Produkte nach Stilprofil, geprüft auf Lieferbarkeit und Größe.
 * Reine Logik (unit-getestet).
 */

/** Allgemeine Bereiche (Schlüssel „slot:…“) – wenn es egal ist, welche genaue Art. */
export const GENERAL_TYPES: { key: string; slot: Slot; label: string; category: string }[] = [
  { key: "slot:top", slot: "top", label: "Oberteil (Hemd, Shirt, Polo)", category: "tops" },
  { key: "slot:mid_layer", slot: "mid_layer", label: "Pullover & Strick", category: "tops" },
  { key: "slot:bottom", slot: "bottom", label: "Hose", category: "bottoms" },
  { key: "slot:outerwear", slot: "outerwear", label: "Jacke oder Mantel", category: "outerwear" },
  { key: "slot:shoes", slot: "shoes", label: "Schuhe", category: "shoes" },
  { key: "slot:one_piece", slot: "one_piece", label: "Anzug", category: "suits" },
  { key: "slot:accessory", slot: "accessory", label: "Accessoire", category: "accessories" },
];

/** Gruppen für die Auswahl: genaue Arten je Bereich. */
export const TYPE_GROUPS: { slot: Slot; label: string }[] = [
  { slot: "top", label: "Oberteile" },
  { slot: "mid_layer", label: "Pullover & Strick" },
  { slot: "bottom", label: "Hosen" },
  { slot: "outerwear", label: "Jacken & Mäntel" },
  { slot: "shoes", label: "Schuhe" },
  { slot: "one_piece", label: "Anzüge" },
  { slot: "belt", label: "Gürtel" },
  { slot: "accessory", label: "Accessoires" },
  { slot: "bag", label: "Taschen" },
];

export type PieceType = {
  key: string;
  label: string;
  slot: Slot;
  /** Slug der Unterkategorie (genaue Art) oder null bei allgemeinem Bereich */
  typeSlug: string | null;
  /** Slug der Hauptkategorie */
  category: string;
};

/** Löst einen Auswahlschlüssel auf; unbekannte Schlüssel → null (nichts erfinden). */
export function resolvePieceType(key: string): PieceType | null {
  const general = GENERAL_TYPES.find((g) => g.key === key);
  if (general) return { key, label: general.label, slot: general.slot, typeSlug: null, category: general.category };
  const info = TYPE_INFO[key];
  if (!info) return null;
  return { key, label: info.label, slot: info.slot, typeSlug: key, category: info.category };
}

/** Größe aus dem Stilprofil für diese Art (null = keine Angabe bzw. Accessoire). */
export function wantedSizeFor(t: PieceType, sizes: Partial<Record<SizeField, string>>): string | null {
  const field = sizeFieldFor(t.slot, t.typeSlug ?? "");
  return field ? sizes[field]?.trim() || null : null;
}

export type PieceSearchResult = {
  typeKey: string;
  typeLabel: string;
  wish: string | null;
  budget: number | null;
  wantedSize: string | null;
  products: ShopProduct[];
  /** Aussortiert: ausverkauft, Seite weg, Größe nicht lieferbar */
  rejected: number;
  /** Ohne belegten Link verworfen */
  discarded: number;
  searches: number;
  note: string | null;
  promptVersion: string;
};
