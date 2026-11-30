import { z } from "zod";
import { SEASON_KEYS, STYLE_KEYS } from "@/lib/wardrobe/vocabulary";
import { MAX_OUTFIT_ITEMS, SLOT_KEYS } from "./slots";

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: `Maximal ${max} Zeichen.` })
    .nullable()
    .optional()
    .transform((v) => (v ? v : null));

const textList = (maxItems: number, maxLen = 60) =>
  z
    .array(z.string().trim().min(1).max(maxLen))
    .max(maxItems)
    .default([])
    .transform((arr) => [...new Map(arr.map((v) => [v.toLowerCase(), v])).values()]);

export const outfitItemSchema = z.object({ itemId: z.uuid(), slot: z.enum(SLOT_KEYS) });

/** Speichern eines Outfits (Editor oder übernommener KI-Vorschlag). */
export const saveOutfitSchema = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(1, { error: "Bitte einen Namen angeben." }).max(200),
  description: text(4000),
  notes: text(4000),
  rationale: text(4000),
  items: z.array(outfitItemSchema).min(1, { error: "Bitte mindestens ein Teil hinzufügen." }).max(MAX_OUTFIT_ITEMS),
  occasions: textList(10),
  seasons: z.array(z.enum(SEASON_KEYS)).max(4).default([]),
  styles: z.array(z.enum(STYLE_KEYS)).max(6).default([]),
  formality: z.number().int().min(1).max(5).nullable().default(null),
  temp_min_c: z.number().int().min(-40).max(50).nullable().default(null),
  temp_max_c: z.number().int().min(-40).max(50).nullable().default(null),
  collectionIds: z.array(z.uuid()).max(30).default([]),
  source: z.enum(["manual", "generator", "stylist"]).default("manual"),
  /** Unvollständige Outfits (z. B. ohne Schuhe) nur nach ausdrücklicher Bestätigung speichern. */
  allowIncomplete: z.boolean().default(false),
  /** Nur bei KI-Vorschlägen (Generator/Stylist): Begründung/Tipps zur Anzeige. */
  aiMeta: z
    .object({
      stylingTips: z.array(z.string().max(200)).max(4).default([]),
      optionalPurchaseHint: z.string().max(240).nullable().default(null),
      request: z.string().max(600).nullable().default(null),
    })
    .optional(),
});
export type SaveOutfitInput = z.input<typeof saveOutfitSchema>;

export const markWornSchema = z.object({
  outfitId: z.uuid(),
  wornOn: z.iso.date(),
  itemIds: z.array(z.uuid()).min(1).max(MAX_OUTFIT_ITEMS),
  laundryItemIds: z.array(z.uuid()).max(MAX_OUTFIT_ITEMS).default([]),
  notes: text(1000),
});
export type MarkWornInput = z.input<typeof markWornSchema>;

export const feedbackSchema = z.object({
  outfitId: z.uuid().nullable().default(null),
  itemIds: z.array(z.uuid()).min(1).max(MAX_OUTFIT_ITEMS),
  reaction: z.enum(["like", "dislike"]).nullable().default(null),
  comment: text(2000),
});
export type FeedbackInput = z.input<typeof feedbackSchema>;
