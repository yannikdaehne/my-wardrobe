import "server-only";
import { z } from "zod";
import type { CategoryNode } from "@/lib/db/categories";
import type { Facets } from "@/lib/db/wardrobe";
import { type WardrobeFilters, parseFilters } from "@/lib/wardrobe/filters";
import { SEASON_KEYS, STATUS_KEYS, STYLE_KEYS } from "@/lib/wardrobe/vocabulary";
import { generateStructured } from "./client";
import { categoryCatalog } from "./item-analysis";
import { SEARCH_SYSTEM } from "./prompts/search";

export const searchSchema = z.object({
  text: z.string().nullable(),
  category_ref: z.string().nullable(),
  brands: z.array(z.string()),
  colors: z.array(z.string()),
  materials: z.array(z.string()),
  fits: z.array(z.string()),
  patterns: z.array(z.string()),
  occasions: z.array(z.string()),
  styles: z.array(z.enum(STYLE_KEYS)),
  seasons: z.array(z.enum(SEASON_KEYS)),
  statuses: z.array(z.enum(STATUS_KEYS)),
  formality_min: z.number().int().nullable(),
  formality_max: z.number().int().nullable(),
  temperature_c: z.number().nullable(),
  favorites_only: z.boolean(),
  sort: z.enum(["category", "newest", "name", "brand", "color", "price_desc", "price_asc", "most_worn", "least_worn", "recently_worn"]).nullable(),
  explanation: z.string(),
  not_applied: z.string().nullable(),
});

export type SearchInterpretation = { filters: WardrobeFilters; explanation: string; notApplied: string | null };

const keep = (values: string[], allowed: { value: string }[] | undefined) => {
  const set = new Map((allowed ?? []).map((a) => [a.value.toLowerCase(), a.value]));
  return values.map((v) => set.get(v.toLowerCase())).filter((v): v is string => Boolean(v));
};

/** Übersetzt eine Freitext-Suche in validierte Filter (nur tatsächlich vorhandene Werte). */
export async function interpretSearch(query: string, facets: Facets, categories: CategoryNode[]): Promise<SearchInterpretation> {
  const catalog = categoryCatalog(categories);
  const list = (k: keyof Facets) => (facets[k] ?? []).slice(0, 80).map((f) => f.value).join(", ") || "–";
  const result = await generateStructured({
    feature: "natural_language_search",
    system: SEARCH_SYSTEM,
    schema: searchSchema,
    maxTokens: 1500,
    effort: "low",
    content: [
      {
        type: "text",
        text: [
          `Kategorien:\n${catalog.text}`,
          `Vorhandene Marken: ${list("brands")}`,
          `Vorhandene Farben: ${list("colors")}`,
          `Vorhandene Materialien: ${list("materials")}`,
          `Vorhandene Passformen: ${list("fits")}`,
          `Vorhandene Muster: ${list("patterns")}`,
          `Vorhandene Anlässe: ${list("occasions")}`,
          `Heutiges Datum: ${new Date().toISOString().slice(0, 10)}`,
          `<anfrage>${query.slice(0, 300)}</anfrage>`,
        ].join("\n\n"),
      },
    ],
  });

  const ref = result.category_ref ? catalog.map.get(result.category_ref) : undefined;
  const filters = parseFilters({});
  filters.q = result.text?.slice(0, 100) || undefined;
  if (ref) {
    filters.category = ref.parentId ?? ref.id;
    if (ref.parentId) filters.subcategory = ref.id;
  }
  filters.brand = keep(result.brands, facets.brands);
  filters.color = keep(result.colors, facets.colors);
  filters.material = keep(result.materials, facets.materials);
  filters.fit = keep(result.fits, facets.fits);
  filters.pattern = keep(result.patterns, facets.patterns);
  filters.occasion = keep(result.occasions, facets.occasions);
  filters.style = result.styles;
  filters.season = result.seasons;
  filters.status = result.statuses;
  if (result.formality_min != null) filters.formalityMin = Math.min(5, Math.max(1, result.formality_min));
  if (result.formality_max != null) filters.formalityMax = Math.min(5, Math.max(1, result.formality_max));
  if (result.temperature_c != null && Number.isFinite(result.temperature_c)) filters.temp = Math.round(result.temperature_c);
  if (result.favorites_only) filters.favorite = true;
  if (result.sort) filters.sort = result.sort;
  return { filters, explanation: result.explanation.slice(0, 300), notApplied: result.not_applied?.slice(0, 300) ?? null };
}
