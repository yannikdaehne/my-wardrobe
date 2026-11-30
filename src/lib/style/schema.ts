import { z } from "zod";
import { STYLE_KEYS } from "@/lib/wardrobe/vocabulary";

const list = (maxItems: number, maxLen = 60) =>
  z
    .array(z.string().trim().min(1).max(maxLen))
    .max(maxItems)
    .default([])
    .transform((arr) => [...new Map(arr.map((v) => [v.toLowerCase(), v])).values()]);

const optText = (max: number) =>
  z.string().trim().max(max, { error: `Maximal ${max} Zeichen.` }).nullable().optional().transform((v) => (v ? v : null));

export const SIZE_FIELDS = {
  top: "Oberteile (S/M/L …)",
  shirt: "Hemden (Kragenweite)",
  jacket: "Sakko/Jacke",
  bottom: "Hosen (Weite/Länge)",
  shoes: "Schuhe (EU)",
} as const;
export type SizeField = keyof typeof SIZE_FIELDS;

export const styleProfileSchema = z
  .object({
    // Gewichtung je Stilrichtung: 0,5 = etwas, 1 = stark (nicht gewählte fehlen)
    style_weights: z.partialRecord(z.enum(STYLE_KEYS), z.union([z.literal(0.5), z.literal(1)])).default({}),
    preferred_colors: list(20),
    disliked_colors: list(20),
    preferred_fits: list(10),
    preferred_materials: list(20),
    preferred_brands: list(30, 120),
    preferred_shops: list(30, 120),
    work_occasions: list(15),
    private_occasions: list(15),
    general_notes: optText(4000),
    height_cm: z.number().int().min(120, { error: "Körpergröße zwischen 120 und 230 cm." }).max(230, { error: "Körpergröße zwischen 120 und 230 cm." }).nullable().default(null),
    sizes: z
      .partialRecord(z.enum(Object.keys(SIZE_FIELDS) as [SizeField, ...SizeField[]]), z.string().trim().max(20))
      .default({})
      .transform((s) => Object.fromEntries(Object.entries(s).filter(([, v]) => v))),
    fit_notes: optText(1000),
  })
  .refine((v) => Object.keys(v.style_weights).length <= 6, { error: "Höchstens sechs Stilrichtungen.", path: ["style_weights"] })
  .refine((v) => !v.preferred_colors.some((c) => v.disliked_colors.map((d) => d.toLowerCase()).includes(c.toLowerCase())), {
    error: "Eine Farbe kann nicht gleichzeitig beliebt und unbeliebt sein.",
    path: ["disliked_colors"],
  });
export type StyleProfileInput = z.input<typeof styleProfileSchema>;

export const LEARNED_KINDS = {
  color_combination: "Farbkombination",
  fit: "Passform",
  item: "Kleidungsstück",
  style: "Stil",
  material: "Material",
  rejected_combination: "Abgelehnte Kombination",
  occasion: "Anlass",
  other: "Sonstiges",
} as const;
export type LearnedKind = keyof typeof LEARNED_KINDS;

export const learnedPreferenceSchema = z.object({
  kind: z.enum(Object.keys(LEARNED_KINDS) as [LearnedKind, ...LearnedKind[]]),
  statement: z.string().trim().min(3, { error: "Bitte etwas genauer beschreiben." }).max(500),
  /** −1 starke Abneigung … +1 starke Vorliebe */
  weight: z.number().min(-1).max(1),
});
