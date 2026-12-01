import { z } from "zod";
import { SEASON_KEYS } from "@/lib/wardrobe/vocabulary";

/** Eigenschaften eines möglichen Neukaufs, die für die Bewertung zählen (vom Nutzer korrigierbar). */
export const candidateSchema = z.object({
  category_id: z.uuid().nullable(),
  subcategory_id: z.uuid().nullable(),
  primary_color: z.string().trim().max(60).nullable(),
  formality: z.number().int().min(1).max(5).nullable(),
  seasons: z.array(z.enum(SEASON_KEYS)).max(4),
});
export type CandidateInput = z.infer<typeof candidateSchema>;

const money = z.number().min(0).max(100_000).nullable();

/** Vorbereitete Angaben aus dem Import (nur zum späteren Vorausfüllen des Formulars; dort erneut geprüft). */
const draftSchema = z.record(z.string(), z.unknown()).refine((d) => JSON.stringify(d).length <= 20_000, "Zu viele Daten");

export const addToWishlistSchema = z.object({
  name: z.string().trim().min(1).max(200),
  brand: z.string().trim().max(120).nullable(),
  productUrl: z.url().max(2048).nullable(),
  retailer: z.string().trim().max(120).nullable(),
  size: z.string().trim().max(40).nullable(),
  price: money,
  currency: z.string().length(3).default("EUR"),
  targetPrice: money,
  priority: z.number().int().min(1).max(5).default(3),
  notes: z.string().trim().max(4000).nullable(),
  candidate: candidateSchema,
  draft: draftSchema,
  /** Bild aus der Zwischenablage, das als Wunschlisten-Bild übernommen wird */
  stagingId: z.string().max(80).nullable(),
  /** Vorschaubild eines Suchtreffers (eigener Speicher, <user>/shopping/thumb-….jpg) – wird als Bild übernommen */
  thumbPath: z.string().max(300).nullable().optional(),
  /** Produktbild laut geprüfter Produktseite – Ersatz, wenn kein Vorschaubild gespeichert ist (Abruf SSRF-geschützt) */
  imageUrl: z.url({ protocol: /^https?$/ }).max(2048).nullable().optional(),
});
export type AddToWishlistInput = z.input<typeof addToWishlistSchema>;

export const updateWishlistSchema = z.object({
  priority: z.number().int().min(1).max(5).optional(),
  targetPrice: money.optional(),
  price: money.optional(),
  size: z.string().trim().max(40).nullable().optional(),
  notes: z.string().trim().max(4000).nullable().optional(),
  status: z.enum(["open", "dismissed"]).optional(),
});
export type UpdateWishlistInput = z.infer<typeof updateWishlistSchema>;

export const budgetSchema = z.object({ amount: z.number().min(0).max(1_000_000).nullable() });

export const WISHLIST_SORTS = {
  priority: "Priorität",
  compatibility: "Kompatibilität",
  price_asc: "Preis (aufsteigend)",
  price_desc: "Preis (absteigend)",
  newest: "Zuletzt hinzugefügt",
} as const;
export type WishlistSort = keyof typeof WISHLIST_SORTS;

export const PRIORITIES: Record<number, string> = { 1: "Sehr hoch", 2: "Hoch", 3: "Mittel", 4: "Niedrig", 5: "Irgendwann" };
