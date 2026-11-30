import "server-only";
import { analyzeWardrobe, recommendAdditions, type Recommendation, type WardrobeAnalysis } from "@/lib/shopping/analysis";
import { assessCompatibility, type CompatibilityResult, type WardrobePiece } from "@/lib/shopping/compatibility";
import type { CandidateInput, WishlistSort } from "@/lib/shopping/schema";
import { createClient } from "@/lib/supabase/server";
import { getCategoryTree } from "./categories";
import { signImagePaths } from "./images";
import { getPickerItems, slotLookup } from "./outfits";

export type PieceView = { id: string; name: string; brand: string | null; imageUrl: string | null };

export type AssessmentView = CompatibilityResult & {
  /** Anzeige-Daten der referenzierten vorhandenen Teile */
  pieces: Record<string, PieceView>;
  categoryLabel: string | null;
};

/** Bewertet einen möglichen Neukauf gegen alle nicht archivierten Teile des Nutzers. */
export async function assessCandidate(c: CandidateInput): Promise<AssessmentView> {
  const [items, tree] = await Promise.all([getPickerItems(), getCategoryTree()]);
  const lookup = slotLookup(tree);
  const wardrobe: WardrobePiece[] = items.map((i) => ({
    id: i.id,
    slot: i.slot,
    categoryLabel: i.categoryLabel,
    primary_color: i.primary_color,
    formality: i.formality,
    seasons: i.seasons,
  }));
  const categoryLabel = lookup.label(c.category_id, c.subcategory_id);
  const result = assessCompatibility(
    { slot: lookup.slot(c.category_id, c.subcategory_id), categoryLabel, primary_color: c.primary_color, formality: c.formality, seasons: c.seasons },
    wardrobe,
  );
  const needed = new Set([...result.matchingIds.slice(0, 12), ...result.similarIds, ...result.examples.flat()]);
  const pieces: Record<string, PieceView> = {};
  for (const i of items) if (needed.has(i.id)) pieces[i.id] = { id: i.id, name: i.name, brand: i.brand, imageUrl: i.imageUrl };
  return { ...result, pieces, categoryLabel };
}

/** Für die Datenbank: kompakte, nachvollziehbare Details (ohne Bild-URLs, die ablaufen). */
export function compatibilityColumns(a: CompatibilityResult) {
  return {
    compatibility_score: a.score,
    compatibility_details: {
      combinations: a.combinations,
      method: a.method,
      partnersBySlot: a.partnersBySlot,
      similarIds: a.similarIds,
      parts: a.parts,
      reasons: a.reasons,
      unknown: a.unknown,
      computedAt: new Date().toISOString(),
    },
    matching_item_ids: a.matchingIds,
    possible_outfits: a.examples,
  };
}

export type WishlistEntry = {
  id: string;
  name: string;
  brand: string | null;
  productUrl: string | null;
  retailer: string | null;
  imageUrl: string | null;
  categoryLabel: string | null;
  color: string | null;
  size: string | null;
  price: number | null;
  targetPrice: number | null;
  currency: string;
  priority: number;
  notes: string | null;
  status: "open" | "purchased" | "dismissed";
  score: number | null;
  combinations: number | null;
  reasons: string[];
  parts: { label: string; points: number; max: number }[];
  method: string | null;
  unknown: string[];
  examples: string[][];
  similarIds: string[];
  matchingIds: string[];
  purchasedItemId: string | null;
  createdAt: string;
  computedAt: string | null;
  priceCheckedAt: string | null;
  /** Angaben für Bewertung und Produktsuche */
  candidate: { categoryId: string | null; subcategoryId: string | null; color: string | null; formality: number | null } | null;
};

type WishlistRow = {
  id: string;
  name: string;
  brand: string | null;
  product_url: string | null;
  retailer: string | null;
  image_path: string | null;
  category_id: string | null;
  color: string | null;
  size: string | null;
  price: number | string | null;
  target_price: number | string | null;
  currency: string;
  priority: number;
  notes: string | null;
  status: WishlistEntry["status"];
  compatibility_score: number | null;
  compatibility_details: Record<string, unknown> | null;
  matching_item_ids: string[] | null;
  possible_outfits: unknown;
  product_data: Record<string, unknown> | null;
  purchased_item_id: string | null;
  price_checked_at: string | null;
  created_at: string;
};

const num = (v: number | string | null) => (v == null ? null : Number(v));
/** Vorschaubild eines Eintrags: Datei „thumbnail-…“ im selben Ordner wie das Anzeigebild (Maße unterscheiden sich). */
function thumbOf(r: Pick<WishlistRow, "image_path" | "product_data">): string | null {
  if (!r.image_path) return null;
  const files = ((r.product_data ?? {}) as { image?: { files?: unknown } }).image?.files;
  const thumb = Array.isArray(files) ? files.find((f): f is string => typeof f === "string" && f.startsWith("thumbnail-")) : undefined;
  return thumb ? r.image_path.replace(/[^/]+$/, thumb) : r.image_path;
}

const WISHLIST_COLUMNS =
  "id, name, brand, product_url, retailer, image_path, category_id, color, size, price, target_price, currency, priority, notes, status, compatibility_score, compatibility_details, matching_item_ids, possible_outfits, product_data, purchased_item_id, price_checked_at, created_at";

export async function listWishlist(opts: { status?: WishlistEntry["status"]; sort?: WishlistSort } = {}): Promise<{ entries: WishlistEntry[]; pieces: Record<string, PieceView> }> {
  const supabase = await createClient();
  let q = supabase.from("wishlist_items").select(WISHLIST_COLUMNS).eq("status", opts.status ?? "open");
  switch (opts.sort ?? "priority") {
    case "compatibility":
      q = q.order("compatibility_score", { ascending: false, nullsFirst: false }).order("priority");
      break;
    case "price_asc":
      q = q.order("price", { ascending: true, nullsFirst: false });
      break;
    case "price_desc":
      q = q.order("price", { ascending: false, nullsFirst: false });
      break;
    case "newest":
      q = q.order("created_at", { ascending: false });
      break;
    default:
      q = q.order("priority").order("compatibility_score", { ascending: false, nullsFirst: false });
  }
  const [{ data }, tree] = await Promise.all([q.limit(300), getCategoryTree()]);
  const rows = (data ?? []) as unknown as WishlistRow[];
  const lookup = slotLookup(tree);
  const signed = await signImagePaths(supabase, rows.map((r) => thumbOf(r) ?? "").filter(Boolean));

  const entries = rows.map((r): WishlistEntry => {
    const d = (r.compatibility_details ?? {}) as Record<string, unknown>;
    const draft = ((r.product_data ?? {}) as { draft?: Record<string, unknown> }).draft ?? {};
    const sub = typeof draft.subcategory_id === "string" ? draft.subcategory_id : null;
    const thumb = thumbOf(r);
    return {
      id: r.id,
      name: r.name,
      brand: r.brand,
      productUrl: r.product_url,
      retailer: r.retailer,
      imageUrl: thumb ? (signed.get(thumb) ?? null) : null,
      categoryLabel: lookup.label(r.category_id, sub),
      color: r.color,
      size: r.size,
      price: num(r.price),
      targetPrice: num(r.target_price),
      currency: r.currency,
      priority: r.priority,
      notes: r.notes,
      status: r.status,
      score: r.compatibility_score,
      combinations: typeof d.combinations === "number" ? d.combinations : null,
      reasons: Array.isArray(d.reasons) ? (d.reasons as string[]) : [],
      parts: Array.isArray(d.parts) ? (d.parts as WishlistEntry["parts"]) : [],
      method: typeof d.method === "string" ? d.method : null,
      unknown: Array.isArray(d.unknown) ? (d.unknown as string[]) : [],
      examples: Array.isArray(r.possible_outfits) ? (r.possible_outfits as string[][]) : [],
      similarIds: Array.isArray(d.similarIds) ? (d.similarIds as string[]) : [],
      matchingIds: r.matching_item_ids ?? [],
      purchasedItemId: r.purchased_item_id,
      createdAt: r.created_at,
      computedAt: typeof d.computedAt === "string" ? d.computedAt : null,
      priceCheckedAt: r.price_checked_at,
      candidate: (() => {
        const c = ((r.product_data ?? {}) as { candidate?: Record<string, unknown> }).candidate;
        if (!c) return null;
        const str = (v: unknown) => (typeof v === "string" ? v : null);
        return { categoryId: str(c.category_id), subcategoryId: str(c.subcategory_id), color: str(c.primary_color), formality: typeof c.formality === "number" ? c.formality : null };
      })(),
    };
  });

  // Bilder der referenzierten Teile (Beispiel-Outfits, Ähnliche) – nur noch vorhandene Teile
  const ids = [...new Set(entries.flatMap((e) => [...e.examples.flat(), ...e.similarIds]))];
  const pieces: Record<string, PieceView> = {};
  if (ids.length) {
    const items = await getPickerItems({ onlyIds: ids });
    for (const i of items) pieces[i.id] = { id: i.id, name: i.name, brand: i.brand, imageUrl: i.imageUrl };
  }
  return { entries, pieces };
}

export type BudgetSummary = {
  /** Monatsbudget (null = keins festgelegt) */
  amount: number | null;
  currency: string;
  /** Summe der Kaufpreise von Teilen mit Kaufdatum im laufenden Monat */
  spent: number;
  /** Teile mit Kaufdatum im Monat, aber ohne Preis (nicht als 0 gewertet) */
  spentUnknown: number;
  /** Summe der offenen Wunschliste (nur Einträge mit Preis) */
  wishlistTotal: number;
  wishlistUnknown: number;
  monthLabel: string;
};

export async function getBudgetSummary(): Promise<BudgetSummary> {
  const supabase = await createClient();
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
  const [{ data: budget }, { data: bought }, { data: wished }] = await Promise.all([
    supabase.from("budgets").select("amount, currency").eq("period", "monthly").is("category_id", null).maybeSingle(),
    supabase.from("clothing_items").select("purchase_price").gte("purchase_date", iso(start)).lt("purchase_date", iso(next)),
    supabase.from("wishlist_items").select("price").eq("status", "open"),
  ]);
  const prices = (rows: { [k: string]: unknown }[] | null, key: string) => (rows ?? []).map((r) => (r[key] == null ? null : Number(r[key])));
  const spentList = prices(bought, "purchase_price");
  const wishList = prices(wished, "price");
  const sum = (l: (number | null)[]) => Math.round(l.reduce<number>((s, v) => s + (v ?? 0), 0) * 100) / 100;
  return {
    amount: budget ? Number(budget.amount) : null,
    currency: budget?.currency ?? "EUR",
    spent: sum(spentList),
    spentUnknown: spentList.filter((v) => v == null).length,
    wishlistTotal: sum(wishList),
    wishlistUnknown: wishList.filter((v) => v == null).length,
    monthLabel: now.toLocaleDateString("de-DE", { month: "long", year: "numeric" }),
  };
}

// ---------------------------------------------------------------------------
// Kleiderschrank-Analyse & Empfehlungen
// ---------------------------------------------------------------------------

export type AnalysisView = {
  analysis: WardrobeAnalysis;
  recommendations: (Recommendation & { categoryId: string | null; subcategoryId: string | null })[];
  pieces: Record<string, PieceView>;
  /** Anzahl ausgeblendeter Empfehlungen */
  dismissedCount: number;
};

/** Analyse und Empfehlungen für den angemeldeten Nutzer (ohne KI, kostenlos). */
export async function getWardrobeAnalysis(): Promise<AnalysisView> {
  const supabase = await createClient();
  const [items, tree, { data: handled }] = await Promise.all([
    getPickerItems(),
    getCategoryTree(),
    supabase.from("shopping_recommendations").select("title, status").in("status", ["dismissed", "wishlisted"]),
  ]);
  const pieces = items.map((i) => ({
    id: i.id,
    name: i.name,
    slot: i.slot,
    categoryLabel: i.categoryLabel,
    primary_color: i.primary_color,
    formality: i.formality,
    seasons: i.seasons,
    wear_count: i.wear_count,
  }));
  const analysis = analyzeWardrobe(pieces);
  const recs = recommendAdditions(pieces, { dismissed: new Set((handled ?? []).map((h) => h.title as string)) });

  // Kategorie je Bereich: Hauptkategorie mit passendem Standard-Bereich, sonst Unterkategorie
  const catFor = (slot: string) => {
    const top = tree.find((c) => c.default_slot === slot);
    if (top) return { categoryId: top.id, subcategoryId: null };
    for (const c of tree) {
      const child = c.children.find((x) => x.default_slot === slot);
      if (child) return { categoryId: c.id, subcategoryId: child.id };
    }
    return { categoryId: null, subcategoryId: null };
  };
  const recommendations = recs.map((r) => ({ ...r, ...catFor(r.slot) }));

  const ids = new Set([...recommendations.flatMap((r) => r.examples.flat()), ...analysis.overlaps.flatMap((o) => o.ids)]);
  const view: Record<string, PieceView> = {};
  for (const i of items) if (ids.has(i.id)) view[i.id] = { id: i.id, name: i.name, brand: i.brand, imageUrl: i.imageUrl };
  return { analysis, recommendations, pieces: view, dismissedCount: (handled ?? []).filter((h) => h.status === "dismissed").length };
}
