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
import { isStagingId, listStaged } from "@/lib/wardrobe/staging";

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

  if (v.stagingId) {
    try {
      const img = await moveStagedToWishlist(supabase, user.id, id, v.stagingId);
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

/** Empfehlung ausblenden – sie erscheint danach nicht mehr in der Liste. */
export async function dismissRecommendationAction(input: RecommendationInput): Promise<Result> {
  return storeRecommendation(input, "dismissed");
}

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

async function storeRecommendation(input: RecommendationInput, status: "dismissed" | "wishlisted"): Promise<Result> {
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

/** Ausgeblendete Empfehlungen wieder anzeigen. */
export async function resetDismissedRecommendationsAction(): Promise<Result> {
  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.from("shopping_recommendations").delete().eq("status", "dismissed");
  if (error) return { ok: false, error: "Konnte nicht zurückgesetzt werden." };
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
});
export type ProductSearchInput = z.infer<typeof productSearchSchema>;

/** Konkrete Produkte per Websuche finden (kostenpflichtig, ca. 0,02–0,04 USD). */
export async function searchProductsAction(input: ProductSearchInput): Promise<Result<ProductSearchResult>> {
  await requireUser();
  const p = productSearchSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "Ungültige Angaben." };
  const v = p.data;
  const supabase = await createClient();
  const catError = await checkCategories(supabase, { category_id: v.categoryId, subcategory_id: v.subcategoryId, primary_color: null, formality: null, seasons: [] });
  if (catError) return { ok: false, error: catError };
  const [{ getCategoryTree }, { slotLookup }, { FORMALITY }, { searchProducts }, { AiError }] = await Promise.all([
    import("@/lib/db/categories"),
    import("@/lib/db/outfits"),
    import("@/lib/wardrobe/vocabulary"),
    import("@/lib/ai/product-search"),
    import("@/lib/ai/errors"),
  ]);
  const label = slotLookup(await getCategoryTree()).label(v.categoryId, v.subcategoryId);
  if (!label && !v.details) return { ok: false, error: "Bitte gib an, was gesucht werden soll (Kategorie oder Beschreibung)." };
  // Anfrage aus geprüften Feldern zusammensetzen (keine freien Prompt-Texte außer der kurzen Beschreibung)
  const request = [
    "Herrenmode.",
    label ? `Art: ${label.replace("›", "–")}.` : null,
    v.details ? `Genauer: ${v.details.replace(/[<>]/g, "")}.` : null,
    v.color ? `Farbe: ${v.color}.` : null,
    v.formality ? `Stil: ${FORMALITY[v.formality as keyof typeof FORMALITY]}.` : null,
    v.maxPrice ? `Preis höchstens ${v.maxPrice} EUR.` : null,
    "Shops mit Versand nach Deutschland.",
  ]
    .filter(Boolean)
    .join(" ");
  try {
    return { ok: true, data: await searchProducts(request) };
  } catch (err) {
    if (err instanceof AiError) return { ok: false, error: err.message };
    console.error("[product-search]", err);
    return { ok: false, error: "Die Produktsuche ist fehlgeschlagen." };
  }
}
