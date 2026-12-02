"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ProductSearchResult } from "@/lib/ai/product-search";
import { requireUser } from "@/lib/auth";
import { WARDROBE_BUCKET } from "@/lib/db/images";
import { type AssessmentView, assessCandidate, compatibilityColumns } from "@/lib/db/shopping";
import { findDuplicates } from "@/lib/db/wardrobe";
import { normalizeProductUrl } from "@/lib/import/url";
import {
  addToWishlistSchema, type AddToWishlistInput, budgetSchema, candidateSchema, type CandidateInput, updateWishlistSchema, type UpdateWishlistInput,
} from "@/lib/shopping/schema";
import { createClient } from "@/lib/supabase/server";
import { emptyDraft, type ImportResult, previewFor } from "@/lib/wardrobe/import-service";
import { isStagingId, listStaged, stageImage } from "@/lib/wardrobe/staging";

type Result<T = undefined> = ({ ok: true } & (T extends undefined ? object : { data: T })) | { ok: false; error: string };

const uuid = z.uuid();

function revalidateShopping() {
  revalidatePath("/wishlist");
  revalidatePath("/shopping");
}

/** Kategorien müssen existieren und für den Nutzer sichtbar sein; Unterkategorie muss zur Hauptkategorie gehören. */
async function checkCategories(supabase: SupabaseClient, c: CandidateInput): Promise<string | null> {
  const ids = [c.category_id, c.subcategory_id].filter((v): v is string => Boolean(v));
  if (!ids.length) return null;
  const { data } = await supabase.from("categories").select("id, parent_id").in("id", ids);
  const found = new Map((data ?? []).map((r) => [r.id as string, r.parent_id as string | null]));
  if (ids.some((id) => !found.has(id))) return "Die gewählte Kategorie existiert nicht.";
  if (c.subcategory_id && c.category_id && found.get(c.subcategory_id) !== c.category_id) return "Die Unterkategorie gehört nicht zur Hauptkategorie.";
  return null;
}

/** Kompatibilität eines möglichen Neukaufs berechnen (ohne KI, kostenlos). */
export async function assessCandidateAction(input: CandidateInput): Promise<Result<AssessmentView>> {
  await requireUser();
  const p = candidateSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "Ungültige Angaben." };
  const supabase = await createClient();
  const catError = await checkCategories(supabase, p.data);
  if (catError) return { ok: false, error: catError };
  return { ok: true, data: await assessCandidate(p.data) };
}

/** Verschiebt die Bilddateien einer Zwischenablage in den Ordner des Wunschlisten-Eintrags. */
async function moveStagedToWishlist(supabase: SupabaseClient, userId: string, wishlistId: string, stagingId: string) {
  if (!isStagingId(stagingId)) return null;
  const files = await listStaged(supabase, userId, stagingId);
  if (!files.some((f) => f.kind === "original")) return null;
  for (const f of files) {
    const { error } = await supabase.storage.from(WARDROBE_BUCKET).move(`${userId}/staging/${stagingId}/${f.name}`, `${userId}/wishlist/${wishlistId}/${f.name}`);
    if (error) throw new Error(error.message);
  }
  const display = files.find((f) => f.kind === "display") ?? files.find((f) => f.kind === "original")!;
  return { imagePath: `${userId}/wishlist/${wishlistId}/${display.name}`, files: files.map((f) => f.name), hash: stagingId.slice(-16) };
}

/**
 * Vorschaubild eines Suchtreffers als Bild für die Wunschliste übernehmen: nur aus dem eigenen shopping-Ordner,
 * aufbereitet wie ein importiertes Bild (Original, Anzeige, Vorschau). Fehlt es (z. B. aufgeräumt), bleibt der Eintrag ohne Bild.
 */
async function stageProductImage(supabase: SupabaseClient, userId: string, src: { thumbPath?: string | null; imageUrl?: string | null }): Promise<string | null> {
  try {
    let raw: Buffer | null = null;
    const ownThumb = src.thumbPath && /^[0-9a-f-]{36}\/shopping\/thumb-[0-9a-f-]{36}\.jpg$/.test(src.thumbPath) && src.thumbPath.startsWith(`${userId}/`);
    if (ownThumb) {
      const { data } = await supabase.storage.from(WARDROBE_BUCKET).download(src.thumbPath!);
      if (data) raw = Buffer.from(await data.arrayBuffer());
    }
    if (!raw && src.imageUrl) {
      const { fetchImage } = await import("@/lib/shopping/product-image");
      raw = await fetchImage(src.imageUrl);
    }
    if (!raw) return null;
    return (await stageImage(supabase, userId, raw)).stagingId;
  } catch (err) {
    console.error("[wishlist] Vorschaubild", (err as Error).message);
    return null;
  }
}

export async function addToWishlistAction(input: AddToWishlistInput): Promise<Result<{ id: string }>> {
  const user = await requireUser();
  const p = addToWishlistSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "Bitte prüfe die Angaben." };
  const v = p.data;
  const supabase = await createClient();
  const catError = await checkCategories(supabase, v.candidate);
  if (catError) return { ok: false, error: catError };

  // Bewertung serverseitig neu berechnen – Werte vom Client werden nicht übernommen
  const assessment = await assessCandidate(v.candidate);
  const id = randomUUID();
  const { error } = await supabase.from("wishlist_items").insert({
    id,
    user_id: user.id,
    name: v.name,
    brand: v.brand,
    product_url: v.productUrl,
    product_url_normalized: normalizeProductUrl(v.productUrl),
    retailer: v.retailer,
    category_id: v.candidate.category_id,
    color: v.candidate.primary_color,
    size: v.size,
    price: v.price,
    target_price: v.targetPrice,
    currency: v.currency,
    priority: v.priority,
    notes: v.notes,
    price_checked_at: v.price != null ? new Date().toISOString() : null,
    product_data: { draft: v.draft, candidate: v.candidate },
    ...compatibilityColumns(assessment),
  });
  if (error) {
    console.error("[wishlist] insert", error.message);
    return { ok: false, error: "Der Eintrag konnte nicht gespeichert werden." };
  }

  const stagingId = v.stagingId ?? (v.thumbPath || v.imageUrl ? await stageProductImage(supabase, user.id, v) : null);
  if (stagingId) {
    try {
      const img = await moveStagedToWishlist(supabase, user.id, id, stagingId);
      if (img) await supabase.from("wishlist_items").update({ image_path: img.imagePath, product_data: { draft: v.draft, candidate: v.candidate, image: img } }).eq("id", id);
    } catch (err) {
      console.error("[wishlist] Bild", (err as Error).message);
    }
  }
  revalidateShopping();
  return { ok: true, data: { id } };
}

export async function updateWishlistItemAction(id: string, patch: UpdateWishlistInput): Promise<Result> {
  await requireUser();
  const p = updateWishlistSchema.safeParse(patch);
  if (!uuid.safeParse(id).success || !p.success) return { ok: false, error: "Ungültige Angaben." };
  const v = p.data;
  const row: Record<string, unknown> = {};
  if (v.priority !== undefined) row.priority = v.priority;
  if (v.targetPrice !== undefined) row.target_price = v.targetPrice;
  if (v.price !== undefined) {
    row.price = v.price;
    row.price_checked_at = v.price != null ? new Date().toISOString() : null;
  }
  if (v.size !== undefined) row.size = v.size;
  if (v.notes !== undefined) row.notes = v.notes;
  if (v.status !== undefined) row.status = v.status;
  if (!Object.keys(row).length) return { ok: true };
  const supabase = await createClient();
  const { error, count } = await supabase.from("wishlist_items").update(row, { count: "exact" }).eq("id", id);
  if (error || !count) return { ok: false, error: "Die Änderung konnte nicht gespeichert werden." };
  revalidateShopping();
  return { ok: true };
}

/** Bewertung mit dem aktuellen Kleiderschrank neu berechnen. */
export async function reassessWishlistItemAction(id: string): Promise<Result> {
  await requireUser();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Ungültige ID." };
  const supabase = await createClient();
  const { data } = await supabase.from("wishlist_items").select("product_data").eq("id", id).maybeSingle();
  if (!data) return { ok: false, error: "Eintrag nicht gefunden." };
  const cand = candidateSchema.safeParse((data.product_data as { candidate?: unknown } | null)?.candidate);
  if (!cand.success) return { ok: false, error: "Für diesen Eintrag fehlen die Angaben zur Bewertung." };
  const assessment = await assessCandidate(cand.data);
  const { error } = await supabase.from("wishlist_items").update(compatibilityColumns(assessment)).eq("id", id);
  if (error) return { ok: false, error: "Die Bewertung konnte nicht gespeichert werden." };
  revalidateShopping();
  return { ok: true };
}

export async function deleteWishlistItemAction(id: string): Promise<Result> {
  const user = await requireUser();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Ungültige ID." };
  const supabase = await createClient();
  const { error, count } = await supabase.from("wishlist_items").delete({ count: "exact" }).eq("id", id);
  if (error || !count) return { ok: false, error: "Der Eintrag konnte nicht gelöscht werden." };
  const folder = `${user.id}/wishlist/${id}`;
  const { data: files } = await supabase.storage.from(WARDROBE_BUCKET).list(folder, { limit: 20 });
  if (files?.length) await supabase.storage.from(WARDROBE_BUCKET).remove(files.map((f) => `${folder}/${f.name}`));
  revalidateShopping();
  return { ok: true };
}

/**
 * Bereitet die Übernahme in den Kleiderschrank vor: Das Wunschlisten-Bild wird in eine neue
 * Zwischenablage kopiert und die Angaben werden wie bei einem Import zum Prüfen geliefert.
 */
export async function prepareWishlistPurchaseAction(id: string): Promise<Result<{ result: ImportResult; name: string }>> {
  const user = await requireUser();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Ungültige ID." };
  const supabase = await createClient();
  const { data: w } = await supabase
    .from("wishlist_items")
    .select("id, name, brand, product_url, retailer, size, price, currency, status, product_data")
    .eq("id", id)
    .maybeSingle();
  if (!w) return { ok: false, error: "Eintrag nicht gefunden." };
  if (w.status === "purchased") return { ok: false, error: "Dieser Eintrag wurde bereits in den Kleiderschrank übernommen." };

  const pd = (w.product_data ?? {}) as { draft?: Record<string, unknown>; candidate?: CandidateInput; image?: { files?: string[]; hash?: string } };
  const base = emptyDraft();
  const fields = {
    ...base.fields,
    ...(pd.draft ?? {}),
    ...(pd.candidate ?? {}),
    name: w.name,
    brand: w.brand,
    size: w.size,
    purchase_price: w.price == null ? null : Number(w.price),
    currency: w.currency,
    retailer: w.retailer,
    product_url: w.product_url,
    // Vorschlag: heute gekauft (im Formular änderbar) – zählt dann fürs Monatsbudget
    purchase_date: new Date().toLocaleDateString("sv-SE"),
  } as ImportResult["draft"]["fields"];

  const staged: ImportResult["staged"] = [];
  const files = pd.image?.files ?? [];
  const hash = pd.image?.hash;
  if (files.length && hash && /^[0-9a-f]{16}$/.test(hash)) {
    const stagingId = `${randomUUID()}-${hash}`;
    let ok = true;
    for (const name of files) {
      const { error } = await supabase.storage.from(WARDROBE_BUCKET).copy(`${user.id}/wishlist/${id}/${name}`, `${user.id}/staging/${stagingId}/${name}`);
      if (error) ok = false;
    }
    if (ok) {
      const preview = await previewFor(supabase, user.id, stagingId, w.product_url, hash);
      staged.push({ stagingId: preview.stagingId, displayUrl: preview.displayUrl, thumbnailUrl: preview.thumbnailUrl, sourceUrl: preview.sourceUrl });
    }
  }

  const duplicates = await findDuplicates(supabase, {
    name: w.name, brand: w.brand, model: (fields.model as string | null) ?? null, color: fields.primary_color, url: w.product_url, hashes: hash ? [hash] : [],
  });
  return {
    ok: true,
    data: {
      name: w.name,
      result: {
        staged,
        draft: { ...base, fields },
        duplicates,
        aiNotice: null,
        warnings: [],
        productPhoto: null,
        photoNotice: "Aus der Wunschliste übernommen. Ein einheitliches Produktfoto kannst du später über „Bilder vereinheitlichen“ erzeugen.",
      },
    },
  };
}

/** Nach dem Speichern im Kleiderschrank: Eintrag als gekauft markieren und verknüpfen. */
export async function markWishlistPurchasedAction(id: string, itemId: string): Promise<Result> {
  await requireUser();
  if (!uuid.safeParse(id).success || !uuid.safeParse(itemId).success) return { ok: false, error: "Ungültige ID." };
  const supabase = await createClient();
  const { data: item } = await supabase.from("clothing_items").select("id").eq("id", itemId).maybeSingle();
  if (!item) return { ok: false, error: "Das Kleidungsstück wurde nicht gefunden." };
  const { error, count } = await supabase.from("wishlist_items").update({ status: "purchased", purchased_item_id: itemId }, { count: "exact" }).eq("id", id);
  if (error || !count) return { ok: false, error: "Der Eintrag konnte nicht aktualisiert werden." };
  revalidateShopping();
  return { ok: true };
}

export async function setMonthlyBudgetAction(amount: number | null): Promise<Result> {
  const user = await requireUser();
  const p = budgetSchema.safeParse({ amount });
  if (!p.success) return { ok: false, error: "Bitte einen gültigen Betrag angeben." };
  const supabase = await createClient();
  if (p.data.amount == null) {
    await supabase.from("budgets").delete().eq("period", "monthly").is("category_id", null);
  } else {
    const { data: existing } = await supabase.from("budgets").select("id").eq("period", "monthly").is("category_id", null).maybeSingle();
    const { error } = existing
      ? await supabase.from("budgets").update({ amount: p.data.amount }).eq("id", existing.id)
      : await supabase.from("budgets").insert({ user_id: user.id, period: "monthly", category_id: null, amount: p.data.amount, currency: "EUR" });
    if (error) return { ok: false, error: "Das Budget konnte nicht gespeichert werden." };
  }
  revalidateShopping();
  return { ok: true };
}

const recommendationSchema = z.object({
  title: z.string().trim().min(1).max(200),
  categoryId: z.uuid().nullable(),
  subcategoryId: z.uuid().nullable(),
  color: z.string().trim().max(60),
  formality: z.number().int().min(1).max(5),
  rationale: z.string().trim().max(1000),
  additional: z.number().int().min(0).max(100_000),
  method: z.string().max(1000),
  examples: z.array(z.array(z.uuid()).max(4)).max(3),
  priority: z.number().int().min(1).max(50),
});
export type RecommendationInput = z.infer<typeof recommendationSchema>;

/** Empfehlung als allgemeinen Wunsch (ohne konkretes Produkt) auf die Wunschliste setzen. */
export async function wishlistRecommendationAction(input: RecommendationInput): Promise<Result<{ id: string }>> {
  const p = recommendationSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "Ungültige Empfehlung." };
  const r = p.data;
  const stored = await storeRecommendation(r, "wishlisted");
  if (!stored.ok) return stored;
  return addToWishlistAction({
    name: r.title,
    brand: null,
    productUrl: null,
    retailer: null,
    size: null,
    price: null,
    targetPrice: null,
    priority: Math.min(5, r.priority),
    notes: `Aus der Kleiderschrank-Analyse: ${r.rationale}`,
    candidate: { category_id: r.categoryId, subcategory_id: r.subcategoryId, primary_color: r.color || null, formality: r.formality, seasons: [] },
    draft: { name: r.title, category_id: r.categoryId, subcategory_id: r.subcategoryId, primary_color: r.color || null, formality: r.formality },
    stagingId: null,
  });
}

async function storeRecommendation(input: RecommendationInput, status: "wishlisted"): Promise<Result> {
  const user = await requireUser();
  const p = recommendationSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "Ungültige Empfehlung." };
  const r = p.data;
  const supabase = await createClient();
  const catError = await checkCategories(supabase, { category_id: r.categoryId, subcategory_id: r.subcategoryId, primary_color: null, formality: null, seasons: [] });
  if (catError) return { ok: false, error: catError };
  const { error } = await supabase.from("shopping_recommendations").insert({
    user_id: user.id,
    title: r.title,
    category_id: r.subcategoryId ?? r.categoryId,
    color: r.color || null,
    rationale: r.rationale,
    priority: Math.min(5, r.priority),
    example_outfits: r.examples,
    additional_combinations: r.additional,
    combination_method: r.method || null,
    status,
  });
  if (error) return { ok: false, error: "Die Empfehlung konnte nicht gespeichert werden." };
  revalidateShopping();
  return { ok: true };
}

const productSearchSchema = z.object({
  categoryId: z.uuid().nullable(),
  subcategoryId: z.uuid().nullable(),
  color: z.string().trim().max(60).nullable(),
  formality: z.number().int().min(1).max(5).nullable(),
  details: z.string().trim().max(120).nullable(),
  maxPrice: z.number().min(1).max(100_000).nullable(),
  /** Passend zu diesem eigenen Teil suchen (Beschreibung kommt aus der Datenbank) */
  anchorItemId: z.uuid().nullable().default(null),
  /** Nur gespeicherte Treffer lesen, nichts Kostenpflichtiges starten */
  cacheOnly: z.boolean().default(false),
  /** Gespeicherte Treffer ignorieren und neu suchen */
  fresh: z.boolean().default(false),
});
export type ProductSearchInput = z.input<typeof productSearchSchema>;
export type StoredProductSearch = ProductSearchResult & { cachedAt: string | null };
const SEARCH_CACHE_DAYS = 7;

/** Konkrete Produkte per Websuche finden (kostenpflichtig, ca. 0,02–0,04 USD). */
export async function searchProductsAction(input: ProductSearchInput): Promise<Result<StoredProductSearch | null>> {
  const user = await requireUser();
  const p = productSearchSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "Ungültige Angaben." };
  const v = p.data;
  const supabase = await createClient();
  const catError = await checkCategories(supabase, { category_id: v.categoryId, subcategory_id: v.subcategoryId, primary_color: null, formality: null, seasons: [] });
  if (catError) return { ok: false, error: catError };
  const [{ getCategoryTree }, { slotLookup }, { FORMALITY, SEASONS }, { searchProducts }, { AiError }, personal, { SIZE_FIELDS }, { data: style }, { data: anchor }] = await Promise.all([
    import("@/lib/db/categories"),
    import("@/lib/db/outfits"),
    import("@/lib/wardrobe/vocabulary"),
    import("@/lib/ai/product-search"),
    import("@/lib/ai/errors"),
    import("@/lib/style/personal"),
    import("@/lib/style/schema"),
    supabase.from("style_preferences").select("*").maybeSingle(),
    v.anchorItemId
      ? supabase.from("clothing_items").select("name, brand, primary_color, materials, formality, seasons").eq("id", v.anchorItemId).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  if (v.anchorItemId && !anchor) return { ok: false, error: "Das gewählte Teil wurde nicht gefunden." };
  const row = (style ?? {}) as Record<string, unknown>;
  const profile = personal.toPersonalProfile(row);
  const strs = (k: string) => (Array.isArray(row[k]) ? (row[k] as string[]) : []);
  const sizes = Object.fromEntries(
    Object.entries((row.sizes as Record<string, string> | null) ?? {}).map(([k, val]) => [SIZE_FIELDS[k as keyof typeof SIZE_FIELDS]?.replace(/ \(.*\)$/, "") ?? k, val]),
  );
  const label = slotLookup(await getCategoryTree()).label(v.categoryId, v.subcategoryId);
  if (!label && !v.details) return { ok: false, error: "Bitte gib an, was gesucht werden soll (Kategorie oder Beschreibung)." };
  // Anfrage aus geprüften Feldern zusammensetzen (keine freien Prompt-Texte außer der kurzen Beschreibung)
  const request = [
    profile.department === "women" ? "Damenmode." : profile.department === "men" ? "Herrenmode." : "Damen- oder Herrenmode (beides möglich).",
    label ? `Art: ${label.replace("›", "–")}.` : null,
    v.details ? `Genauer: ${v.details.replace(/[<>]/g, "")}.` : null,
    v.color ? `Farbe: ${v.color}.` : null,
    v.formality ? `Stil: ${FORMALITY[v.formality as keyof typeof FORMALITY]}.` : null,
    v.maxPrice ? `Preis höchstens ${v.maxPrice} EUR.` : null,
    anchor ? `Passend zu diesem vorhandenen Teil: ${anchorText(anchor, FORMALITY, SEASONS)}.` : null,
    "Shops mit Versand nach Deutschland.",
  ]
    .filter(Boolean)
    .join(" ");
  // Persönliches Profil als eigener, klar getrennter Abschnitt (nur Angaben des Nutzers)
  const context = personal.shoppingContext(profile, {
    brands: strs("preferred_brands"),
    shops: strs("preferred_shops"),
    dislikedColors: v.color ? [] : strs("disliked_colors"),
    fitNotes: typeof row.fit_notes === "string" ? row.fit_notes : null,
    sizes,
  });
  // Gespeicherte Treffer: gleiche Anfrage + gleiches Profil → keine erneuten Kosten
  const { createHash } = await import("node:crypto");
  const cacheKey = createHash("sha256").update(JSON.stringify([request, context])).digest("hex").slice(0, 40);
  if (!v.fresh) {
    const { data: cached } = await supabase.from("analysis_cache").select("result, created_at, expires_at").eq("feature", "product_search").eq("cache_key", cacheKey).maybeSingle();
    if (cached && (!cached.expires_at || new Date(cached.expires_at) > new Date())) {
      return { ok: true, data: { ...(cached.result as ProductSearchResult), cachedAt: cached.created_at as string } };
    }
  }
  if (v.cacheOnly) return { ok: true, data: null };
  try {
    const result = await searchProducts(request, context);
    await supabase.from("analysis_cache").upsert(
      { user_id: user.id, feature: "product_search", cache_key: cacheKey, result, created_at: new Date().toISOString(), expires_at: new Date(Date.now() + SEARCH_CACHE_DAYS * 864e5).toISOString() },
      { onConflict: "user_id,feature,cache_key" },
    );
    return { ok: true, data: { ...result, cachedAt: null } };
  } catch (err) {
    if (err instanceof AiError) return { ok: false, error: err.message };
    console.error("[product-search]", err);
    return { ok: false, error: "Die Produktsuche ist fehlgeschlagen." };
  }
}

function anchorText(
  a: { name: unknown; brand: unknown; primary_color: unknown; materials: unknown; formality: unknown; seasons: unknown },
  formality: Record<number, string>,
  seasons: Record<string, string>,
): string {
  const clean = (x: unknown, max = 60) => (typeof x === "string" ? x.replace(/[<>\r\n"]+/g, " ").trim().slice(0, max) : "");
  const parts = [
    clean(a.name, 80),
    clean(a.primary_color) && `Farbe ${clean(a.primary_color)}`,
    Array.isArray(a.materials) && a.materials.length ? `Material ${a.materials.slice(0, 3).map((m) => clean(m, 30)).join("/")}` : "",
    typeof a.formality === "number" ? formality[a.formality] : "",
    Array.isArray(a.seasons) && a.seasons.length ? (a.seasons as string[]).map((x) => seasons[x] ?? x).join("/") : "",
  ].filter(Boolean);
  return parts.join(", ");
}

const capsuleSchema = z.object({ season: z.enum(["cold", "warm"]), size: z.enum(["compact", "standard", "large"]) });

/** Capsule Wardrobe für eine Saison erstellen bzw. neu erstellen (Claude Opus, ca. 0,05–0,15 USD). */
export async function createCapsuleAction(input: z.input<typeof capsuleSchema>): Promise<Result> {
  const user = await requireUser();
  const p = capsuleSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "Ungültige Angaben." };
  const supabase = await createClient();
  const [{ data: style }, { getPickerItems }, { capsuleProfileLines }, { createCapsule, readCapsules }, { removeCapsuleImages }, { AiError }] = await Promise.all([
    supabase.from("style_preferences").select("*").maybeSingle(),
    import("@/lib/db/outfits"),
    import("@/lib/db/shopping-view"),
    import("@/lib/ai/capsule-wardrobe"),
    import("@/lib/ai/capsule-images"),
    import("@/lib/ai/errors"),
  ]);
  const row = (style ?? {}) as Record<string, unknown>;
  const disliked = Array.isArray(row.disliked_colors) ? (row.disliked_colors as string[]) : [];
  try {
    const [items, old] = await Promise.all([getPickerItems(), readCapsules()]);
    await createCapsule({ userId: user.id, season: p.data.season, size: p.data.size, items, profileLines: capsuleProfileLines(row), dislikedColors: disliked, department: row.department === "men" || row.department === "women" || row.department === "all" ? row.department : null });
    // Beispielbilder der vorigen Capsule gehören nicht mehr dazu
    await removeCapsuleImages(user.id, old[p.data.season]?.missing).catch(() => undefined);
    revalidatePath("/shopping");
    return { ok: true };
  } catch (err) {
    if (err instanceof AiError) return { ok: false, error: err.message };
    console.error("[capsule]", err);
    return { ok: false, error: "Die Capsule konnte nicht erstellt werden. Bitte versuche es erneut." };
  }
}

const outfitShopSchema = z.object({
  /** Eigene Teile, um die das Outfit gebaut wird (0–4; leer = ganz neues Outfit) */
  anchorItemIds: z.array(z.uuid()).max(4),
  /** Obergrenze in EUR für alle neuen Teile zusammen */
  budget: z.number().int().min(20).max(20_000).nullable().default(null),
  /** Freie Beschreibung, wofür das Outfit sein soll (hat Vorrang vor dem Stilprofil) */
  wish: z.string().max(1000).nullable().default(null),
  /** Nur gespeichertes Ergebnis lesen, nichts Kostenpflichtiges starten */
  cacheOnly: z.boolean().default(false),
  /** Gespeichertes Ergebnis ignorieren und neu zusammenstellen */
  fresh: z.boolean().default(false),
});
export type OutfitShopActionInput = z.input<typeof outfitShopSchema>;
/**
 * Beispielbilder (KI) für die fehlenden Teile einer Capsule erzeugen – läuft automatisch nach dem Erstellen,
 * bei Fehlschlägen erneut aufrufbar (nur Bilder, die noch fehlen; je Bild ca. 0,034 USD).
 */
export async function capsuleImagesAction(input: { season: "cold" | "warm" }): Promise<Result<{ done: number; failed: number }>> {
  const user = await requireUser();
  const season = z.enum(["cold", "warm"]).safeParse(input?.season);
  if (!season.success) return { ok: false, error: "Ungültige Angaben." };
  const supabase = await createClient();
  const [{ data: style }, { generateCapsuleImages }, { isImageAiConfigured }, { AiError }] = await Promise.all([
    supabase.from("style_preferences").select("department").maybeSingle(),
    import("@/lib/ai/capsule-images"),
    import("@/lib/ai/client"),
    import("@/lib/ai/errors"),
  ]);
  if (!isImageAiConfigured()) return { ok: false, error: "Die Bilderzeugung ist nicht eingerichtet." };
  const dep = style?.department === "men" || style?.department === "women" ? style.department : null;
  try {
    const r = await generateCapsuleImages(user.id, season.data, dep);
    revalidatePath("/shopping");
    return { ok: true, data: r };
  } catch (err) {
    if (err instanceof AiError) return { ok: false, error: err.message };
    console.error("[capsule-images]", err);
    return { ok: false, error: "Die Beispielbilder konnten nicht erzeugt werden." };
  }
}

export type StoredOutfitShop = import("@/lib/shopping/outfit-shop").StoredOutfitShopRow & { cachedAt: string | null; cacheKey: string; imageUrl: string | null };

async function withImageUrl(supabase: SupabaseClient, row: import("@/lib/shopping/outfit-shop").StoredOutfitShopRow, cacheKey: string, cachedAt: string | null): Promise<StoredOutfitShop> {
  let imageUrl: string | null = null;
  if (row.image?.path) {
    const { signImagePaths } = await import("@/lib/db/images");
    imageUrl = (await signImagePaths(supabase, [row.image.path])).get(row.image.path) ?? null;
  }
  return { ...row, cachedAt, cacheKey, imageUrl };
}
const OUTFIT_SHOP_CACHE_DAYS = 7;

/**
 * „Outfit zum Teil“: Outfit aus neuen Teilen zu einem eigenen Teil planen und Produkte dazu suchen
 * (kostenpflichtig, ca. 0,07–0,12 USD). Ergebnisse werden 7 Tage gespeichert.
 */
export async function shopOutfitAction(input: OutfitShopActionInput): Promise<Result<StoredOutfitShop | null>> {
  const user = await requireUser();
  const p = outfitShopSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "Ungültige Angaben." };
  const v = p.data;
  const supabase = await createClient();
  const [{ getPickerItems }, { FORMALITY, SEASONS }, personal, { capsuleProfileLines }, { SIZE_FIELDS }, { seasonFocus }, { cleanWish }, { data: style }] = await Promise.all([
    import("@/lib/db/outfits"),
    import("@/lib/wardrobe/vocabulary"),
    import("@/lib/style/personal"),
    import("@/lib/db/shopping-view"),
    import("@/lib/style/schema"),
    import("@/lib/shopping/season"),
    import("@/lib/shopping/outfit-shop"),
    supabase.from("style_preferences").select("*").maybeSingle(),
  ]);
  const items = await getPickerItems();
  const ids = [...new Set(v.anchorItemIds)].sort();
  const anchors = ids.map((id) => items.find((i) => i.id === id));
  if (anchors.some((a) => !a)) return { ok: false, error: "Ein gewähltes Teil wurde nicht gefunden." };
  const chosen = anchors as NonNullable<(typeof anchors)[number]>[];

  const row = (style ?? {}) as Record<string, unknown>;
  const profile = personal.toPersonalProfile(row);
  const strs = (k: string) => (Array.isArray(row[k]) ? (row[k] as string[]) : []);
  const sizes = Object.fromEntries(
    Object.entries((row.sizes as Record<string, string> | null) ?? {}).map(([k, val]) => [SIZE_FIELDS[k as keyof typeof SIZE_FIELDS]?.replace(/ \(.*\)$/, "") ?? k, val]),
  );
  const focus = seasonFocus(new Date());
  const seasonWords = [focus.current, ...(focus.upcoming ? [focus.upcoming.season] : [])].map((s) => SEASONS[s as keyof typeof SEASONS] ?? s);
  const department = profile.department === "women" ? "Damenmode" : profile.department === "men" ? "Herrenmode" : "Damen- oder Herrenmode";
  const clean = (x: string | null | undefined, max = 60) => (x ?? "").replace(/[<>\r\n"]+/g, " ").trim().slice(0, max);
  const describe = (anchor: (typeof chosen)[number]) =>
    [
      clean(anchor.categoryLabel),
      clean(anchor.name, 80),
      anchor.brand ? `Marke ${clean(anchor.brand)}` : "",
      anchor.primary_color ? `Farbe ${clean(anchor.primary_color)}` : "",
      anchor.materials.length ? `Material ${anchor.materials.slice(0, 3).map((m) => clean(m, 30)).join("/")}` : "",
      anchor.fit ? `Schnitt ${clean(anchor.fit)}` : "",
      anchor.formality ? FORMALITY[anchor.formality as keyof typeof FORMALITY] : "",
      anchor.seasons.length ? anchor.seasons.map((s) => SEASONS[s as keyof typeof SEASONS] ?? s).join("/") : "",
    ]
      .filter(Boolean)
      .join(", ");
  const anchorTexts = chosen.map(describe);
  const owned = items
    .filter((i) => !ids.includes(i.id))
    .slice(0, 150)
    .map((i) => `- ${clean(i.categoryLabel, 40) || i.slot}: ${clean(i.name, 60)}${i.primary_color ? ` (${clean(i.primary_color, 30)})` : ""}`);
  const profileLines = capsuleProfileLines(row);
  const searchContext = personal.shoppingContext(profile, {
    brands: strs("preferred_brands"),
    shops: strs("preferred_shops"),
    dislikedColors: strs("disliked_colors"),
    fitNotes: typeof row.fit_notes === "string" ? row.fit_notes : null,
    sizes,
  });
  const wish = cleanWish(v.wish);

  // Gleiches Teil + Anlass + Profil + Jahreszeit (+ Prompt-Version) → gespeichertes Ergebnis, keine erneuten Kosten
  const [{ createHash }, { OUTFIT_SHOP_PROMPT_VERSION: version }] = await Promise.all([import("node:crypto"), import("@/lib/ai/prompts/outfit-shop")]);
  const cacheKey = createHash("sha256").update(JSON.stringify([version, ids, anchorTexts, v.budget, wish, seasonWords, profileLines, searchContext])).digest("hex").slice(0, 40);
  if (!v.fresh) {
    const { data: cached } = await supabase.from("analysis_cache").select("result, created_at, expires_at").eq("feature", "outfit_shopping").eq("cache_key", cacheKey).maybeSingle();
    const done = cached && (cached.result as { stage?: string } | null)?.stage !== "planned";
    if (cached && done && (!cached.expires_at || new Date(cached.expires_at) > new Date())) {
      return { ok: true, data: await withImageUrl(supabase, cached.result as import("@/lib/shopping/outfit-shop").StoredOutfitShopRow, cacheKey, cached.created_at as string) };
    }
  }
  if (v.cacheOnly) return { ok: true, data: null };

  const [{ planOutfit }, { AiError }, { OUTFIT_SHOP_PROMPT_VERSION }] = await Promise.all([
    import("@/lib/ai/outfit-shop"),
    import("@/lib/ai/errors"),
    import("@/lib/ai/prompts/outfit-shop"),
  ]);
  try {
    const shopInput = {
      anchors: anchorTexts,
      anchorSlots: chosen.map((a) => a.slot),
      budget: v.budget,
      season: seasonWords.join(" (bald ") + (seasonWords.length > 1 ? ")" : ""),
      wish,
      owned,
      profileLines,
      searchContext,
      department,
      dislikedColors: strs("disliked_colors"),
      // Größen aus dem Stilprofil (Schlüssel wie SIZE_FIELDS) – für die Prüfung der Produktseiten
      sizes: Object.fromEntries(Object.entries((row.sizes as Record<string, unknown> | null) ?? {}).filter(([k, val]) => k in SIZE_FIELDS && typeof val === "string" && val.trim())) as Partial<Record<keyof typeof SIZE_FIELDS, string>>,
    };
    // Schritt 1: nur planen – die Seite zeigt den Plan sofort; Produkte sucht Schritt 2 (findShopProductsAction)
    const plan = await planOutfit(shopInput);
    const result: import("@/lib/shopping/outfit-shop").StoredOutfitShopRow = {
      title: plan.title,
      idea: plan.idea,
      pieces: plan.pieces.map((p) => ({ ...p, products: [] })),
      note: null,
      searches: 0,
      discarded: 0,
      rejected: 0,
      promptVersion: OUTFIT_SHOP_PROMPT_VERSION,
      anchors: chosen.map((a) => ({ itemId: a.id, slot: a.slot })),
      budget: v.budget,
      wish,
      image: null,
      stage: "planned",
      ctx: { anchors: anchorTexts, searchContext, department, wish, sizes: shopInput.sizes as Record<string, string>, season: shopInput.season },
    };
    // Ein älteres Bild zu diesem Schlüssel („Anderer Vorschlag“) gehört nicht mehr dazu
    const { data: old } = await supabase.from("analysis_cache").select("result").eq("feature", "outfit_shopping").eq("cache_key", cacheKey).maybeSingle();
    await removeShopImage(supabase, user.id, (old?.result as { image?: { path?: string } } | null)?.image?.path);
    await supabase.from("analysis_cache").upsert(
      { user_id: user.id, feature: "outfit_shopping", cache_key: cacheKey, result, created_at: new Date().toISOString(), expires_at: new Date(Date.now() + OUTFIT_SHOP_CACHE_DAYS * 864e5).toISOString() },
      { onConflict: "user_id,feature,cache_key" },
    );
    return { ok: true, data: { ...result, ctx: undefined, cachedAt: null, cacheKey, imageUrl: null } };
  } catch (err) {
    if (err instanceof AiError) return { ok: false, error: err.message };
    console.error("[outfit-shop]", err);
    return { ok: false, error: "Das Outfit konnte nicht zusammengestellt werden." };
  }
}

/**
 * Schritt 2 von „Outfit zusammenstellen“: Produkte zum gespeicherten Plan suchen (je Teil parallel) und
 * prüfen. Alle Angaben stammen aus dem gespeicherten Plan, nicht vom Client.
 */
export async function findShopProductsAction(input: { cacheKey: string }): Promise<Result<StoredOutfitShop>> {
  const user = await requireUser();
  const p = z.object({ cacheKey: z.string().regex(/^[0-9a-f]{40}$/) }).safeParse(input);
  if (!p.success) return { ok: false, error: "Ungültige Angaben." };
  const supabase = await createClient();
  const { data: cached } = await supabase.from("analysis_cache").select("result").eq("feature", "outfit_shopping").eq("cache_key", p.data.cacheKey).maybeSingle();
  const row = cached?.result as import("@/lib/shopping/outfit-shop").StoredOutfitShopRow | undefined;
  if (!row?.ctx || !Array.isArray(row.pieces)) return { ok: false, error: "Das Outfit wurde nicht gefunden. Bitte neu zusammenstellen." };
  if (row.stage !== "planned") return { ok: true, data: await withImageUrl(supabase, { ...row, ctx: undefined }, p.data.cacheKey, null) };

  const [{ findOutfitProducts }, { AiError }] = await Promise.all([import("@/lib/ai/outfit-shop"), import("@/lib/ai/errors")]);
  try {
    const plan = { title: row.title, idea: row.idea, pieces: row.pieces };
    const found = await findOutfitProducts(plan, { ...row.ctx, userId: user.id });
    const done: import("@/lib/shopping/outfit-shop").StoredOutfitShopRow = { ...row, ...found, stage: "done", ctx: undefined };
    await supabase.from("analysis_cache").update({ result: done }).eq("feature", "outfit_shopping").eq("cache_key", p.data.cacheKey);
    return { ok: true, data: await withImageUrl(supabase, done, p.data.cacheKey, null) };
  } catch (err) {
    if (err instanceof AiError) return { ok: false, error: err.message };
    console.error("[outfit-shop/products]", err);
    return { ok: false, error: "Die Produktsuche ist fehlgeschlagen." };
  }
}

async function removeShopImage(supabase: SupabaseClient, userId: string, path: string | null | undefined) {
  if (path && path.startsWith(`${userId}/shopping/`) && !path.includes("..")) {
    const { WARDROBE_BUCKET: bucket } = await import("@/lib/db/images");
    await supabase.storage.from(bucket).remove([path]);
  }
}

const shopImageSchema = z.object({
  cacheKey: z.string().regex(/^[0-9a-f]{40}$/),
});

/**
 * Model-Bild zu einem gespeicherten „Outfit zu einem Teil“ (Google Gemini, ca. 0,03 USD).
 * Alle Angaben kommen aus dem gespeicherten Ergebnis, nicht vom Client. Für jedes neue Teil wird
 * das Foto des ersten abrufbaren Produkts als Vorlage genutzt, sonst die Beschreibung.
 */
export async function visualizeShopOutfitAction(input: z.input<typeof shopImageSchema>): Promise<Result<{ imageUrl: string | null; shown: (string | null)[]; modelType: "male" | "female" }>> {
  const user = await requireUser();
  const p = shopImageSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "Ungültige Angaben." };
  const supabase = await createClient();
  const { data: cached } = await supabase.from("analysis_cache").select("result").eq("feature", "outfit_shopping").eq("cache_key", p.data.cacheKey).maybeSingle();
  const row = cached?.result as import("@/lib/shopping/outfit-shop").StoredOutfitShopRow | undefined;
  if (!Array.isArray(row?.anchors) || !Array.isArray(row.pieces)) return { ok: false, error: "Das Outfit wurde nicht gefunden. Bitte neu zusammenstellen." };

  // Model (Mann/Frau) ergibt sich aus der Mode-Abteilung im Stilprofil
  const { getDefaultModelType } = await import("@/lib/db/style");
  const modelType = await getDefaultModelType();
  if (!modelType) {
    return { ok: false, error: (await import("@/lib/style/personal")).MODEL_TYPE_MISSING };
  }

  const [{ visualizeShopOutfit }, { fetchImage, fetchProductImage }, { pieceSlot, pieceImageName }, { AiError }] = await Promise.all([
    import("@/lib/ai/outfit-visualization"),
    import("@/lib/shopping/product-image"),
    import("@/lib/shopping/outfit-shop"),
    import("@/lib/ai/errors"),
  ]);
  // Produktfotos parallel laden: je Teil der erste Treffer mit abrufbarem Bild
  const refs = await Promise.all(
    row.pieces.map(async (piece) => {
      for (const prod of piece.products.slice(0, 2)) {
        // Bild aus der Prüfung der Produktseite zuerst, sonst die Seite erneut auswerten
        const img = (prod.image ? await fetchImage(prod.image) : null) ?? (await fetchProductImage(prod.url));
        if (img) return { url: prod.url, img };
      }
      return null;
    }),
  );
  try {
    const out = await visualizeShopOutfit(
      row.anchors,
      row.pieces.map((piece, i) => {
        const slot = pieceSlot(piece);
        return { slot: slot === "other" ? "other" : slot, name: pieceImageName(piece), color: piece.color, reference: refs[i]?.img ?? null };
      }),
      modelType,
    );
    const shown = refs.map((r) => r?.url ?? null);
    await removeShopImage(supabase, user.id, row.image?.path);
    const image = { path: out.path, modelType, model: out.model, createdAt: new Date().toISOString(), shown };
    await supabase.from("analysis_cache").update({ result: { ...row, image } }).eq("feature", "outfit_shopping").eq("cache_key", p.data.cacheKey);
    return { ok: true, data: { imageUrl: out.url, shown, modelType } };
  } catch (err) {
    if (err instanceof AiError) return { ok: false, error: err.message };
    console.error("[outfit-shop-image]", err);
    return { ok: false, error: "Das Bild konnte nicht erzeugt werden." };
  }
}

const wishlistOutfitSchema = z.object({ cacheKey: z.string().regex(/^[0-9a-f]{40}$/) });

/**
 * Ganzes Outfit auf die Wunschliste: je neuem Teil das Hauptprodukt (im Bild gezeigt, sonst der erste
 * Treffer). Alle Angaben stammen aus dem gespeicherten Ergebnis, nicht vom Client. Bereits gemerkte
 * Links werden nicht doppelt angelegt.
 */
export async function wishlistShopOutfitAction(input: z.input<typeof wishlistOutfitSchema>): Promise<Result<{ added: string[]; existing: string[]; skipped: number }>> {
  await requireUser();
  const p = wishlistOutfitSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "Ungültige Angaben." };
  const supabase = await createClient();
  const { data: cached } = await supabase.from("analysis_cache").select("result").eq("feature", "outfit_shopping").eq("cache_key", p.data.cacheKey).maybeSingle();
  const row = cached?.result as import("@/lib/shopping/outfit-shop").StoredOutfitShopRow | undefined;
  if (!row || !Array.isArray(row.pieces)) return { ok: false, error: "Das Outfit wurde nicht gefunden. Bitte neu zusammenstellen." };

  const [{ getCategoryTree }, { mainProduct }] = await Promise.all([import("@/lib/db/categories"), import("@/lib/shopping/outfit-shop")]);
  const typeIds: Record<string, { categoryId: string; subcategoryId: string | null }> = {};
  for (const c of await getCategoryTree()) {
    if (!c.isCustom) typeIds[c.slug] = { categoryId: c.id, subcategoryId: null };
    for (const s of c.children) if (s.user_id === null) typeIds[s.slug] = { categoryId: c.id, subcategoryId: s.id };
  }

  const picks = row.pieces.map((piece, i) => ({ piece, product: mainProduct(piece.products, row.image?.shown?.[i] ?? null) }));
  const urls = picks.flatMap((x) => (x.product ? [normalizeProductUrl(x.product.url)].filter((u): u is string => Boolean(u)) : []));
  const { data: open } = urls.length
    ? await supabase.from("wishlist_items").select("product_url_normalized").in("product_url_normalized", urls).neq("status", "dismissed")
    : { data: [] };
  const known = new Set((open ?? []).map((r) => r.product_url_normalized as string));

  const added: string[] = [];
  const existing: string[] = [];
  let skipped = 0;
  for (const { piece, product } of picks) {
    if (!product) {
      skipped++;
      continue;
    }
    if (known.has(normalizeProductUrl(product.url) ?? "")) {
      existing.push(product.url);
      continue;
    }
    const ids = typeIds[piece.type];
    const r = await addToWishlistAction({
      name: product.name,
      brand: product.brand,
      productUrl: product.url,
      retailer: product.retailer || product.host,
      size: null,
      price: product.price,
      currency: product.price != null ? (product.currency ?? "EUR") : "EUR",
      targetPrice: null,
      priority: 3,
      notes: `Outfit „${row.title}“: ${piece.label} in ${piece.color}. ${piece.why}`.slice(0, 4000),
      candidate: { category_id: ids?.categoryId ?? null, subcategory_id: ids?.subcategoryId ?? null, primary_color: piece.color, formality: null, seasons: [] },
      draft: { name: product.name, brand: product.brand, category_id: ids?.categoryId ?? null, subcategory_id: ids?.subcategoryId ?? null, primary_color: piece.color },
      stagingId: null,
      thumbPath: product.thumbPath ?? null,
      imageUrl: product.image ?? null,
    });
    if (!r.ok) return { ok: false, error: added.length ? `${added.length} Teile gemerkt, dann Fehler: ${r.error}` : r.error };
    added.push(product.url);
  }
  return { ok: true, data: { added, existing, skipped } };
}

const pieceSearchSchema = z.object({
  /** Art: „slot:shoes“ (allgemein) oder genaue Art wie „loafers“ */
  typeKey: z.string().min(1).max(40),
  /** Freie Beschreibung (Anlass, Stil …) – hat Vorrang vor dem Stilprofil */
  wish: z.string().max(1000).nullable().default(null),
  /** Höchstpreis in EUR */
  budget: z.number().int().min(10).max(20_000).nullable().default(null),
  cacheOnly: z.boolean().default(false),
  fresh: z.boolean().default(false),
});
export type PieceSearchActionInput = z.input<typeof pieceSearchSchema>;
export type StoredPieceSearch = import("@/lib/shopping/piece-finder").PieceSearchResult & { cachedAt: string | null };

/**
 * „Passendes Teil finden“: eine Art (z. B. Schuhe) mit optionaler Beschreibung und Budget →
 * Produkte nach Stilprofil, geprüft auf Lieferbarkeit und Größe (ca. 0,04–0,07 USD, 7 Tage gespeichert).
 */
export async function searchPieceAction(input: PieceSearchActionInput): Promise<Result<StoredPieceSearch | null>> {
  const user = await requireUser();
  const p = pieceSearchSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "Ungültige Angaben." };
  const v = p.data;
  const [{ resolvePieceType, wantedSizeFor }, { cleanWish }, { getPickerItems }, personal, { capsuleProfileLines }, { SIZE_FIELDS }, { seasonFocus }, { SEASONS }] = await Promise.all([
    import("@/lib/shopping/piece-finder"),
    import("@/lib/shopping/outfit-shop"),
    import("@/lib/db/outfits"),
    import("@/lib/style/personal"),
    import("@/lib/db/shopping-view"),
    import("@/lib/style/schema"),
    import("@/lib/shopping/season"),
    import("@/lib/wardrobe/vocabulary"),
  ]);
  const type = resolvePieceType(v.typeKey);
  if (!type) return { ok: false, error: "Bitte wähle aus, was du suchst." };
  const supabase = await createClient();
  const [{ data: style }, items] = await Promise.all([supabase.from("style_preferences").select("*").maybeSingle(), getPickerItems()]);

  const row = (style ?? {}) as Record<string, unknown>;
  const profile = personal.toPersonalProfile(row);
  const strs = (k: string) => (Array.isArray(row[k]) ? (row[k] as string[]) : []);
  const sizes = Object.fromEntries(
    Object.entries((row.sizes as Record<string, unknown> | null) ?? {}).filter(([k, val]) => k in SIZE_FIELDS && typeof val === "string" && val.trim()),
  ) as Partial<Record<keyof typeof SIZE_FIELDS, string>>;
  const wantedSize = wantedSizeFor(type, sizes);
  const focus = seasonFocus(new Date());
  const season = [focus.current, ...(focus.upcoming ? [focus.upcoming.season] : [])].map((s) => SEASONS[s as keyof typeof SEASONS] ?? s).join(" (bald ") + (focus.upcoming ? ")" : "");
  const department = profile.department === "women" ? "Damenmode" : profile.department === "men" ? "Herrenmode" : "Damen- oder Herrenmode";
  const clean = (x: string | null | undefined, max = 60) => (x ?? "").replace(/[<>\r\n"]+/g, " ").trim().slice(0, max);
  const owned = items.slice(0, 150).map((i) => `- ${clean(i.categoryLabel, 40) || i.slot}: ${clean(i.name, 60)}${i.primary_color ? ` (${clean(i.primary_color, 30)})` : ""}`);
  const profileLines = capsuleProfileLines(row);
  const searchContext = personal.shoppingContext(profile, {
    brands: strs("preferred_brands"),
    shops: strs("preferred_shops"),
    dislikedColors: strs("disliked_colors"),
    fitNotes: typeof row.fit_notes === "string" ? row.fit_notes : null,
  });
  const wish = cleanWish(v.wish);

  // Gleiche Art + Beschreibung + Budget + Profil + Jahreszeit → gespeichertes Ergebnis, keine Kosten
  const [{ createHash }, { PIECE_SEARCH_PROMPT_VERSION }] = await Promise.all([import("node:crypto"), import("@/lib/ai/prompts/piece-search")]);
  // Mit Prompt-Version: Nach Änderungen an Suche oder Prüfung gelten alte Ergebnisse nicht mehr
  const cacheKey = createHash("sha256").update(JSON.stringify([PIECE_SEARCH_PROMPT_VERSION, type.key, wish, v.budget, wantedSize, season, profileLines, searchContext])).digest("hex").slice(0, 40);
  if (!v.fresh) {
    const { data: cached } = await supabase.from("analysis_cache").select("result, created_at, expires_at").eq("feature", "piece_search").eq("cache_key", cacheKey).maybeSingle();
    if (cached && (!cached.expires_at || new Date(cached.expires_at) > new Date())) {
      const stored = cached.result as StoredPieceSearch;
      const { signThumbs } = await import("@/lib/db/shop-thumbs");
      return { ok: true, data: { ...stored, products: await signThumbs(stored.products ?? []), cachedAt: cached.created_at as string } };
    }
  }
  if (v.cacheOnly) return { ok: true, data: null };

  const [{ searchPiece }, { AiError }] = await Promise.all([import("@/lib/ai/piece-search"), import("@/lib/ai/errors")]);
  try {
    // Vorschaubilder eines älteren Ergebnisses zu diesem Schlüssel („Neu suchen“) entfernen
    const [{ removeThumbs, signThumbs }, { data: old }] = await Promise.all([
      import("@/lib/db/shop-thumbs"),
      supabase.from("analysis_cache").select("result").eq("feature", "piece_search").eq("cache_key", cacheKey).maybeSingle(),
    ]);
    await removeThumbs(user.id, (old?.result as StoredPieceSearch | undefined)?.products);
    const result = await searchPiece({ userId: user.id, type, wish, budget: v.budget, wantedSize, department, season, profileLines, searchContext, owned });
    await supabase.from("analysis_cache").upsert(
      { user_id: user.id, feature: "piece_search", cache_key: cacheKey, result, created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 7 * 864e5).toISOString() },
      { onConflict: "user_id,feature,cache_key" },
    );
    return { ok: true, data: { ...result, products: await signThumbs(result.products), cachedAt: null } };
  } catch (err) {
    if (err instanceof AiError) return { ok: false, error: err.message };
    console.error("[piece-search]", err);
    return { ok: false, error: "Die Suche ist fehlgeschlagen." };
  }
}
