import { z } from "zod";
import { SEASON_KEYS, STATUS_KEYS, STYLE_KEYS } from "./vocabulary";

/**
 * Filter & Sortierung des Kleiderschranks. Der Zustand liegt in der URL
 * (teilbar, Zurück-Taste funktioniert, serverseitig gerendert).
 */

export const SORTS = {
  category: "Kategorie",
  newest: "Zuletzt hinzugefügt",
  name: "Alphabetisch",
  brand: "Marke",
  color: "Farbe",
  price_desc: "Kaufpreis (absteigend)",
  price_asc: "Kaufpreis (aufsteigend)",
  most_worn: "Am häufigsten getragen",
  least_worn: "Am seltensten getragen",
  recently_worn: "Zuletzt getragen",
} as const;
export type SortKey = keyof typeof SORTS;
/** Standardsortierung: nach Kategorie (Reihenfolge der Kategorienverwaltung), dann Unterkategorie, dann Name */
export const DEFAULT_SORT: SortKey = "category";
/** Zusätzliche Spalten, die die Kategorie-Sortierung braucht (Many-to-one-Einbettung, sortierbar in PostgREST) */
export const CATEGORY_SORT_EMBED = "sort_cat:categories!category_id(sort_order), sort_sub:categories!subcategory_id(sort_order)";

const list = <T extends z.ZodType>(item: T) =>
  z
    .union([item, z.array(item)])
    .optional()
    .transform((v) => (v == null ? [] : Array.isArray(v) ? v : [v]));

const num = z.coerce.number().finite().optional().catch(undefined);

export const filtersSchema = z.object({
  q: z.string().trim().max(120).optional().catch(undefined),
  category: z.uuid().optional().catch(undefined),
  subcategory: z.uuid().optional().catch(undefined),
  brand: list(z.string().max(120)).catch([]),
  color: list(z.string().max(60)).catch([]),
  material: list(z.string().max(60)).catch([]),
  fit: list(z.string().max(60)).catch([]),
  size: list(z.string().max(40)).catch([]),
  pattern: list(z.string().max(60)).catch([]),
  style: list(z.enum(STYLE_KEYS)).catch([]),
  season: list(z.enum(SEASON_KEYS)).catch([]),
  occasion: list(z.string().max(60)).catch([]),
  status: list(z.enum(STATUS_KEYS)).catch([]),
  tag: list(z.uuid()).catch([]),
  formalityMin: num,
  formalityMax: num,
  temp: num,
  priceMin: num,
  priceMax: num,
  favorite: z
    .enum(["1", "true"])
    .optional()
    .catch(undefined)
    .transform((v) => (v ? true : undefined)),
  sort: z.enum(Object.keys(SORTS) as [SortKey, ...SortKey[]]).catch(DEFAULT_SORT).default(DEFAULT_SORT),
});

export type WardrobeFilters = z.infer<typeof filtersSchema>;

type RawParams = Record<string, string | string[] | undefined> | URLSearchParams;

export function parseFilters(params: RawParams): WardrobeFilters {
  const obj: Record<string, string | string[]> = {};
  if (params instanceof URLSearchParams) {
    for (const key of new Set(params.keys())) {
      const all = params.getAll(key);
      obj[key] = all.length > 1 ? all : all[0];
    }
  } else {
    for (const [k, v] of Object.entries(params)) if (v !== undefined) obj[k] = v;
  }
  return filtersSchema.parse(obj);
}

export function serializeFilters(filters: Partial<WardrobeFilters>): URLSearchParams {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined || value === null || value === "") continue;
    if (key === "sort" && value === DEFAULT_SORT) continue;
    if (Array.isArray(value)) value.forEach((v) => sp.append(key, String(v)));
    else sp.set(key, value === true ? "1" : String(value));
  }
  return sp;
}

/** Anzahl aktiver Filter (ohne Suche und Sortierung) – für die Filter-Schaltfläche. */
export function activeFilterCount(f: WardrobeFilters): number {
  let n = 0;
  for (const [k, v] of Object.entries(f)) {
    if (k === "q" || k === "sort") continue;
    if (Array.isArray(v)) n += v.length ? 1 : 0;
    else if (v !== undefined && v !== null) n += 1;
  }
  return n;
}

/** Entfernt Zeichen, die in PostgREST-Filterausdrücken Sonderbedeutung haben. */
export function sanitizeSearchTerm(q: string): string {
  return q
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}\s'’-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
}

/** Minimale Schnittstelle des Supabase-Query-Builders, die hier benötigt wird. */
export interface FilterableQuery<T> {
  eq(column: string, value: unknown): T;
  neq(column: string, value: unknown): T;
  in(column: string, values: readonly unknown[]): T;
  overlaps(column: string, value: string[]): T;
  gte(column: string, value: unknown): T;
  lte(column: string, value: unknown): T;
  or(filters: string, options?: { referencedTable?: string }): T;
  order(column: string, options?: { ascending?: boolean; nullsFirst?: boolean; referencedTable?: string }): T;
}

export function applyFilters<T extends FilterableQuery<T>>(query: T, f: WardrobeFilters): T {
  let q = query;
  if (f.q) {
    const term = sanitizeSearchTerm(f.q);
    if (term) {
      const quoted = `"${term.replace(/"/g, "")}"`;
      const like = `"*${term.replace(/"/g, "")}*"`;
      q = q.or(
        [`search_vector.wfts(german).${quoted}`, `name.ilike.${like}`, `brand.ilike.${like}`, `model.ilike.${like}`].join(","),
      );
    }
  }
  if (f.category) q = q.eq("category_id", f.category);
  if (f.subcategory) q = q.eq("subcategory_id", f.subcategory);
  if (f.brand.length) q = q.in("brand", f.brand);
  if (f.color.length) q = q.in("primary_color", f.color);
  if (f.fit.length) q = q.in("fit", f.fit);
  if (f.size.length) q = q.in("size", f.size);
  if (f.pattern.length) q = q.in("pattern", f.pattern);
  if (f.material.length) q = q.overlaps("materials", f.material);
  if (f.style.length) q = q.overlaps("styles", f.style);
  if (f.season.length) q = q.overlaps("seasons", f.season);
  if (f.occasion.length) q = q.overlaps("occasions", f.occasion);
  if (f.tag.length) q = q.in("clothing_tags.tag_id", f.tag);
  q = f.status.length ? q.in("status", f.status) : q.neq("status", "archived");
  if (f.favorite) q = q.eq("is_favorite", true);
  if (f.formalityMin !== undefined) q = q.gte("formality", Math.round(f.formalityMin));
  if (f.formalityMax !== undefined) q = q.lte("formality", Math.round(f.formalityMax));
  if (f.priceMin !== undefined) q = q.gte("purchase_price", f.priceMin);
  if (f.priceMax !== undefined) q = q.lte("purchase_price", f.priceMax);
  if (f.temp !== undefined) {
    // Teile ohne Temperaturangabe gelten als nicht eingeschränkt
    const t = Math.round(f.temp);
    q = q.or(`temp_min_c.is.null,temp_min_c.lte.${t}`).or(`temp_max_c.is.null,temp_max_c.gte.${t}`);
  }

  switch (f.sort) {
    case "category":
      // Ohne Kategorie ans Ende; innerhalb gleicher Reihenfolge alphabetisch
      return q
        .order("sort_cat(sort_order)", { ascending: true, nullsFirst: false })
        .order("category_id", { ascending: true, nullsFirst: false })
        .order("sort_sub(sort_order)", { ascending: true, nullsFirst: false })
        .order("subcategory_id", { ascending: true, nullsFirst: false })
        .order("name", { ascending: true })
        .order("id", { ascending: true });
    case "name":
      return q.order("name", { ascending: true });
    case "brand":
      return q.order("brand", { ascending: true, nullsFirst: false }).order("name", { ascending: true });
    case "color":
      return q.order("primary_color", { ascending: true, nullsFirst: false }).order("name", { ascending: true });
    case "price_desc":
      return q.order("purchase_price", { ascending: false, nullsFirst: false });
    case "price_asc":
      return q.order("purchase_price", { ascending: true, nullsFirst: false });
    case "most_worn":
      return q.order("wear_count", { ascending: false }).order("last_worn_on", { ascending: false, nullsFirst: false });
    case "least_worn":
      return q.order("wear_count", { ascending: true }).order("last_worn_on", { ascending: true, nullsFirst: true });
    case "recently_worn":
      return q.order("last_worn_on", { ascending: false, nullsFirst: false });
    default:
      return q.order("created_at", { ascending: false });
  }
}
