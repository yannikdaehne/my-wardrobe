import { z } from "zod";
import { SEASON_KEYS, STATUS_KEYS, STYLE_KEYS } from "./vocabulary";

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: `Maximal ${max} Zeichen.` })
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()
    .transform((v) => v ?? null);

const textList = (maxItems: number, maxLen = 60) =>
  z
    .array(z.string().trim().min(1).max(maxLen))
    .max(maxItems)
    .default([])
    .transform((arr) => [...new Map(arr.map((v) => [v.toLowerCase(), v])).values()]);

const optionalNumber = (min: number, max: number) =>
  z
    .union([z.number(), z.string(), z.null()])
    .optional()
    .transform((v, ctx) => {
      if (v === null || v === undefined || v === "") return null;
      const n = typeof v === "number" ? v : Number(String(v).replace(",", "."));
      if (!Number.isFinite(n) || n < min || n > max) {
        ctx.addIssue({ code: "custom", message: `Wert zwischen ${min} und ${max} erwartet.` });
        return z.NEVER;
      }
      return n;
    });

const uuid = z.uuid({ error: "Ungültige ID." });

/** Validierung aller Kleidungsfelder (Anforderung 6.3) für Anlegen und Bearbeiten. */
export const itemFieldsSchema = z
  .object({
    name: z.string().trim().min(1, { error: "Bitte einen Namen angeben." }).max(200),
    brand: text(120),
    model: text(120),
    category_id: uuid.nullable().optional().transform((v) => v ?? null),
    subcategory_id: uuid.nullable().optional().transform((v) => v ?? null),
    primary_color: text(60),
    secondary_colors: textList(8),
    color_shade: text(60),
    pattern: text(60),
    materials: textList(8),
    fit: text(60),
    cut: text(60),
    size: text(40),
    styles: z.array(z.enum(STYLE_KEYS)).max(6).default([]),
    formality: optionalNumber(1, 5).transform((v) => (v == null ? null : Math.round(v))),
    occasions: textList(12),
    seasons: z.array(z.enum(SEASON_KEYS)).max(4).default([]),
    temp_min_c: optionalNumber(-40, 50).transform((v) => (v == null ? null : Math.round(v))),
    temp_max_c: optionalNumber(-40, 50).transform((v) => (v == null ? null : Math.round(v))),
    purchase_price: optionalNumber(0, 100_000).transform((v) => (v == null ? null : Math.round(v * 100) / 100)),
    currency: z.string().regex(/^[A-Z]{3}$/).default("EUR"),
    purchase_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable()
      .optional()
      .or(z.literal(""))
      .transform((v) => (v ? v : null)),
    retailer: text(120),
    product_url: z
      .string()
      .trim()
      .max(2048)
      .nullable()
      .optional()
      .transform((v, ctx) => {
        if (!v) return null;
        try {
          const u = new URL(v);
          if (u.protocol !== "http:" && u.protocol !== "https:") throw new Error();
          return u.toString();
        } catch {
          ctx.addIssue({ code: "custom", message: "Bitte einen gültigen Link (https://…) angeben." });
          return z.NEVER;
        }
      }),
    description: text(8000),
    notes: text(4000),
    care_instructions: text(2000),
    condition: z.enum(["new", "very_good", "good", "worn", "damaged"]).nullable().optional().transform((v) => v ?? null),
    status: z.enum(STATUS_KEYS).default("available"),
    is_favorite: z.boolean().default(false),
    tags: textList(20, 50),
  })
  .refine((v) => v.temp_min_c == null || v.temp_max_c == null || v.temp_min_c <= v.temp_max_c, {
    error: "Die Mindesttemperatur muss unter der Höchsttemperatur liegen.",
    path: ["temp_max_c"],
  });

export type ItemFields = z.infer<typeof itemFieldsSchema>;
export type ItemFieldsInput = z.input<typeof itemFieldsSchema>;

/** Herkunft und Konfidenz der KI-Erkennung je Feld. */
export const confidenceSchema = z.enum(["confirmed", "likely", "guess"]);
export type Confidence = z.infer<typeof confidenceSchema>;

export const createItemSchema = z.object({
  fields: itemFieldsSchema,
  stagingIds: z.array(z.string().regex(/^[a-z0-9-]{8,64}$/)).max(8).default([]),
  primaryStagingId: z.string().regex(/^[a-z0-9-]{8,64}$/).nullable().optional(),
  source: z.enum(["manual", "url", "image", "camera", "wishlist", "import"]).default("manual"),
  aiMetadata: z.record(z.string(), z.unknown()).default({}),
});
export type CreateItemInput = z.input<typeof createItemSchema>;
