/**
 * Handgeschriebene Zeilentypen für die in Phase 1 genutzten Abfragen.
 * Sobald ein Supabase-Projekt verknüpft ist, werden vollständige Typen mit
 * `npm run db:types` nach src/lib/db/database.types.ts generiert.
 */
export type ItemStatus =
  | "available"
  | "laundry"
  | "dry_cleaning"
  | "lent"
  | "stored"
  | "unavailable"
  | "archived";

export const itemStatusLabels: Record<ItemStatus, string> = {
  available: "Verfügbar",
  laundry: "In der Wäsche",
  dry_cleaning: "In der Reinigung",
  lent: "Verliehen",
  stored: "Eingelagert",
  unavailable: "Nicht verfügbar",
  archived: "Archiviert",
};

export type ItemCard = {
  id: string;
  name: string;
  brand: string | null;
  primary_color: string | null;
  status: ItemStatus;
  wear_count: number;
  last_worn_on: string | null;
  created_at: string;
  imageUrl: string | null;
};

export type OutfitCard = {
  id: string;
  name: string;
  is_favorite: boolean;
  created_at: string;
  imageUrls: string[];
  /** KI-Model-Bild, sofern vorhanden und noch passend zu den aktuellen Teilen */
  modelImageUrl?: string | null;
  /** Anlässe des Outfits (nur in „Meine Outfits“ geladen, für die Gruppierung) */
  occasions?: string[];
};
