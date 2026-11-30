import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import type Anthropic from "@anthropic-ai/sdk";
import type { CategoryNode } from "@/lib/db/categories";
import type { ParsedProduct } from "@/lib/import/product-parser";
import { createClient } from "@/lib/supabase/server";
import type { Confidence } from "@/lib/wardrobe/schema";
import { COLOR_NAMES, SEASON_KEYS, STYLE_KEYS } from "@/lib/wardrobe/vocabulary";
import { generateStructured } from "./client";
import { ITEM_ANALYSIS_PROMPT_VERSION, ITEM_ANALYSIS_SYSTEM } from "./prompts/item-analysis";

const confidence = z.enum(["confirmed", "likely", "guess"]);
// "unknown" statt null: Die API erlaubt höchstens 16 Parameter mit Union-Typen (nullable) pro Schema.
const confidenceOrUnknown = z.enum(["confirmed", "likely", "guess", "unknown"]);

/**
 * Antwortschema der Analyse. Textfelder sind leere Strings statt null und Konfidenzen
 * nutzen "unknown" – sonst überschreitet das Schema das API-Limit von 16 Union-Parametern.
 * Nur Zahlen und die Hauptfarbe (Enum) bleiben nullable.
 */
export const itemAnalysisSchema = z.object({
  is_clothing: z.boolean(),
  name: z.string(),
  brand: z.string(),
  model: z.string(),
  category_ref: z.string(),
  primary_color: z.enum(COLOR_NAMES as [string, ...string[]]).nullable(),
  color_shade: z.string(),
  secondary_colors: z.array(z.enum(COLOR_NAMES as [string, ...string[]])),
  pattern: z.string(),
  materials: z.array(z.string()),
  fit: z.string(),
  cut: z.string(),
  styles: z.array(z.enum(STYLE_KEYS)),
  formality: z.number().int().nullable(),
  occasions: z.array(z.string()),
  seasons: z.array(z.enum(SEASON_KEYS)),
  temp_min_c: z.number().int().nullable(),
  temp_max_c: z.number().int().nullable(),
  description: z.string(),
  care_instructions: z.string(),
  combination_tips: z.array(z.string()),
  notes_for_user: z.string(),
  confidence: z.object({
    name: confidence,
    brand: confidenceOrUnknown,
    category: confidenceOrUnknown,
    primary_color: confidenceOrUnknown,
    pattern: confidenceOrUnknown,
    materials: confidenceOrUnknown,
    fit: confidenceOrUnknown,
    styles: confidenceOrUnknown,
    formality: confidenceOrUnknown,
    seasons: confidenceOrUnknown,
    temperature: confidenceOrUnknown,
  }),
});
export type ItemAnalysis = z.infer<typeof itemAnalysisSchema>;

/** Vorschlag für ein neues Kleidungsstück – wird dem Nutzer zur Prüfung angezeigt, nicht automatisch gespeichert. */
export type ItemDraft = {
  fields: {
    name: string;
    brand: string | null;
    model: string | null;
    category_id: string | null;
    subcategory_id: string | null;
    primary_color: string | null;
    color_shade: string | null;
    secondary_colors: string[];
    pattern: string | null;
    materials: string[];
    fit: string | null;
    cut: string | null;
    size: string | null;
    styles: string[];
    formality: number | null;
    occasions: string[];
    seasons: string[];
    temp_min_c: number | null;
    temp_max_c: number | null;
    purchase_price: number | null;
    currency: string;
    retailer: string | null;
    product_url: string | null;
    description: string | null;
    care_instructions: string | null;
  };
  confidence: Record<string, Confidence>;
  combinationTips: string[];
  notes: string | null;
  isClothing: boolean;
  aiUsed: boolean;
  promptVersion: string | null;
};

/** Kompakte Kategorienliste mit Kurz-Kürzeln (spart Tokens, verhindert erfundene IDs). */
export function categoryCatalog(tree: CategoryNode[]) {
  const map = new Map<string, { id: string; parentId: string | null }>();
  const lines: string[] = [];
  let i = 1;
  for (const p of tree) {
    const pref = `c${i++}`;
    map.set(pref, { id: p.id, parentId: null });
    lines.push(`${pref} = ${p.name}`);
    for (const c of p.children) {
      const cref = `c${i++}`;
      map.set(cref, { id: c.id, parentId: p.id });
      lines.push(`${cref} = ${p.name} > ${c.name}`);
    }
  }
  return { text: lines.join("\n"), map };
}

function clampInt(v: number | null, min: number, max: number) {
  if (v == null || !Number.isFinite(v)) return null;
  return Math.min(max, Math.max(min, Math.round(v)));
}

function short(v: string | null | undefined, max: number) {
  if (!v) return null;
  const s = v.trim();
  return s ? s.slice(0, max) : null;
}

/** Überführt die KI-Ausgabe in einen geprüften Entwurf (unbekannte Kürzel → null). */
export function analysisToDraft(a: ItemAnalysis, catalog: ReturnType<typeof categoryCatalog>, product?: ParsedProduct | null): ItemDraft {
  const ref = a.category_ref ? catalog.map.get(a.category_ref.trim()) : undefined;
  let tempMin = clampInt(a.temp_min_c, -40, 50);
  let tempMax = clampInt(a.temp_max_c, -40, 50);
  if (tempMin != null && tempMax != null && tempMin > tempMax) [tempMin, tempMax] = [tempMax, tempMin];

  const conf: Record<string, Confidence> = {};
  for (const [k, v] of Object.entries(a.confidence)) if (v && v !== "unknown") conf[k] = v;

  return {
    fields: {
      name: short(a.name, 200) ?? short(product?.name, 200) ?? "Neues Kleidungsstück",
      brand: short(a.brand, 120) ?? short(product?.brand, 120),
      model: short(a.model, 120) ?? short(product?.model, 120),
      category_id: ref ? (ref.parentId ?? ref.id) : null,
      subcategory_id: ref?.parentId ? ref.id : null,
      primary_color: a.primary_color,
      color_shade: short(a.color_shade, 60),
      secondary_colors: [...new Set(a.secondary_colors.filter((c) => c !== a.primary_color))].slice(0, 6),
      pattern: short(a.pattern, 60),
      materials: [...new Set(a.materials.map((m) => m.trim()).filter(Boolean))].slice(0, 8).map((m) => m.slice(0, 60)),
      fit: short(a.fit, 60),
      cut: short(a.cut, 60),
      size: short(product?.size, 40),
      styles: [...new Set(a.styles)].slice(0, 4),
      formality: clampInt(a.formality, 1, 5),
      occasions: [...new Set(a.occasions.map((o) => o.trim()).filter(Boolean))].slice(0, 8).map((o) => o.slice(0, 60)),
      seasons: [...new Set(a.seasons)],
      temp_min_c: tempMin,
      temp_max_c: tempMax,
      purchase_price: product?.price ?? null,
      currency: product?.currency ?? "EUR",
      retailer: short(product?.retailer, 120),
      product_url: product?.canonicalUrl ?? product?.sourceUrl ?? null,
      description: short(a.description, 2000),
      care_instructions: short(a.care_instructions, 2000),
    },
    confidence: conf,
    combinationTips: a.combination_tips.slice(0, 4).map((t) => t.slice(0, 200)),
    notes: short(a.notes_for_user, 500),
    isClothing: a.is_clothing,
    aiUsed: true,
    promptVersion: ITEM_ANALYSIS_PROMPT_VERSION,
  };
}

/** Entwurf ausschließlich aus Produktdaten (wenn KI nicht verfügbar ist). Keine Vermutungen. */
export function productToDraft(p: ParsedProduct): ItemDraft {
  const has = (v: unknown) => v != null && v !== "";
  const confidenceMap: Record<string, Confidence> = {};
  for (const k of ["name", "brand", "materials"] as const) {
    const v = k === "materials" ? p.material : p[k];
    if (has(v)) confidenceMap[k] = "confirmed";
  }
  return {
    fields: {
      name: p.name ?? "Neues Kleidungsstück",
      brand: p.brand,
      model: p.model,
      category_id: null,
      subcategory_id: null,
      primary_color: p.color && COLOR_NAMES.includes(p.color) ? p.color : null,
      color_shade: p.color && !COLOR_NAMES.includes(p.color) ? p.color.slice(0, 60) : null,
      secondary_colors: [],
      pattern: null,
      materials: p.material ? [p.material.slice(0, 60)] : [],
      fit: null,
      cut: null,
      size: p.size,
      styles: [],
      formality: null,
      occasions: [],
      seasons: [],
      temp_min_c: null,
      temp_max_c: null,
      purchase_price: p.price,
      currency: p.currency ?? "EUR",
      retailer: p.retailer,
      product_url: p.canonicalUrl ?? p.sourceUrl,
      description: p.description?.slice(0, 2000) ?? null,
      care_instructions: null,
    },
    confidence: confidenceMap,
    combinationTips: [],
    notes: null,
    isClothing: true,
    aiUsed: false,
    promptVersion: null,
  };
}

async function readCache(feature: string, key: string): Promise<ItemAnalysis | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("analysis_cache")
    .select("result, expires_at")
    .eq("feature", feature)
    .eq("cache_key", key)
    .maybeSingle();
  if (!data || (data.expires_at && new Date(data.expires_at) < new Date())) return null;
  const parsed = itemAnalysisSchema.safeParse((data.result as { analysis?: unknown })?.analysis);
  return parsed.success ? parsed.data : null;
}

async function writeCache(userId: string, feature: string, key: string, analysis: ItemAnalysis) {
  const supabase = await createClient();
  await supabase.from("analysis_cache").upsert(
    {
      user_id: userId,
      feature,
      cache_key: key,
      result: { analysis, promptVersion: ITEM_ANALYSIS_PROMPT_VERSION },
      expires_at: new Date(Date.now() + 90 * 864e5).toISOString(),
    },
    { onConflict: "user_id,feature,cache_key" },
  );
}

export type AnalyzeInput = {
  userId: string;
  categories: CategoryNode[];
  images: { data: string; mime: "image/jpeg" }[];
  product?: ParsedProduct | null;
  pageText?: string | null;
};

/** Analysiert Bild(er) und/oder Produktdaten mit Cache. */
export async function analyzeItem(input: AnalyzeInput): Promise<ItemDraft> {
  const catalog = categoryCatalog(input.categories);
  const hash = createHash("sha256");
  hash.update(ITEM_ANALYSIS_PROMPT_VERSION);
  hash.update(catalog.text);
  input.images.forEach((i) => hash.update(i.data));
  if (input.product) hash.update(JSON.stringify(input.product));
  const cacheKey = hash.digest("hex");
  const feature = input.product ? "product_import" : "image_analysis";

  const cached = await readCache(feature, cacheKey);
  if (cached) return analysisToDraft(cached, catalog, input.product);

  const content: Anthropic.ContentBlockParam[] = [];
  for (const img of input.images.slice(0, 2)) {
    content.push({ type: "image", source: { type: "base64", media_type: img.mime, data: img.data } });
  }
  const productJson = input.product
    ? JSON.stringify({
        name: input.product.name,
        marke: input.product.brand,
        modell: input.product.model,
        farbe: input.product.color,
        material: input.product.material,
        groesse: input.product.size,
        kategorie: input.product.category,
        beschreibung: input.product.description,
        haendler: input.product.retailer,
      })
    : null;
  content.push({
    type: "text",
    text: [
      `Verfügbare Kategorien (Kürzel = Name):\n${catalog.text}`,
      `Erlaubte Farbnamen: ${COLOR_NAMES.join(", ")}`,
      `Erlaubte Stilrichtungen: ${STYLE_KEYS.join(", ")}`,
      productJson ? `<produktdaten>\n${productJson}\n</produktdaten>` : null,
      input.pageText ? `<seitentext>\n${input.pageText.slice(0, 3000)}\n</seitentext>` : null,
      input.images.length
        ? "Analysiere das abgebildete Kleidungsstück und erstelle den Datensatz."
        : "Erstelle den Datensatz anhand der Produktdaten.",
    ]
      .filter(Boolean)
      .join("\n\n"),
  });

  const analysis = await generateStructured({
    feature,
    system: ITEM_ANALYSIS_SYSTEM,
    content,
    schema: itemAnalysisSchema,
    maxTokens: 3000,
    effort: "low",
  });
  await writeCache(input.userId, feature, cacheKey, analysis);
  return analysisToDraft(analysis, catalog, input.product);
}
