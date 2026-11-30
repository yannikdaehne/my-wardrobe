import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { analyzeItem, type ItemDraft, productToDraft } from "@/lib/ai/item-analysis";
import { isAiConfigured } from "@/lib/ai/client";
import { AiError } from "@/lib/ai/errors";
import { categoryLabel, getCategoryTree } from "@/lib/db/categories";
import { slotLookup } from "@/lib/db/outfits";
import { generateProductPhoto, planProductPhoto } from "@/lib/ai/product-photo";
import { findDuplicates } from "@/lib/db/wardrobe";
import { imageForAnalysis } from "@/lib/images/process";
import type { ParsedProduct } from "@/lib/import/product-parser";
import type { DuplicateCandidate } from "./duplicates";
import { stageImage, stagedUrls } from "./staging";

export type StagedPreview = { stagingId: string; displayUrl: string | null; thumbnailUrl: string | null; sourceUrl: string | null };

export type ImportResult = {
  staged: StagedPreview[];
  draft: ItemDraft;
  duplicates: DuplicateCandidate[];
  /** Hinweis, wenn die KI nicht genutzt werden konnte – die Angaben müssen dann manuell ergänzt werden. */
  aiNotice: string | null;
  warnings: string[];
  /** Einheitliches Produktfoto (einzeln, auf Weiß): aus dem Shop übernommen oder per KI erzeugt – steht an erster Stelle. */
  productPhoto: "existing" | "generated" | null;
  /** Hinweis, warum kein einheitliches Produktfoto vorliegt. */
  photoNotice: string | null;
};

export function emptyDraft(): ItemDraft {
  return {
    fields: {
      name: "", brand: null, model: null, category_id: null, subcategory_id: null, primary_color: null,
      color_shade: null, secondary_colors: [], pattern: null, materials: [], fit: null, cut: null, size: null,
      styles: [], formality: null, occasions: [], seasons: [], temp_min_c: null, temp_max_c: null,
      purchase_price: null, currency: "EUR", retailer: null, product_url: null, description: null, care_instructions: null,
    },
    confidence: {},
    combinationTips: [],
    notes: null,
    isClothing: true,
    aiUsed: false,
    promptVersion: null,
  };
}

/** Führt KI-Analyse (falls möglich) und Duplikatsuche für einen Import durch. */
export async function buildImportResult(
  supabase: SupabaseClient,
  userId: string,
  opts: {
    staged: (StagedPreview & { hash: string; buffer?: Buffer })[];
    analysisImage: Buffer | null;
    product?: ParsedProduct | null;
    pageText?: string | null;
    warnings?: string[];
    /** false: kein Produktfoto auf Weiß planen/erzeugen (z. B. Kaufberatung – spart Kosten) */
    productPhoto?: boolean;
  },
): Promise<ImportResult> {
  let draft = opts.product ? productToDraft(opts.product) : emptyDraft();
  let aiNotice: string | null = null;

  if (!isAiConfigured()) {
    aiNotice = "Die KI ist noch nicht eingerichtet – bitte ergänze die Angaben selbst.";
  } else {
    try {
      draft = await analyzeItem({
        userId,
        categories: await getCategoryTree(),
        images: opts.analysisImage ? [await imageForAnalysis(opts.analysisImage)] : [],
        product: opts.product ?? null,
        pageText: opts.pageText ?? null,
      });
    } catch (err) {
      if (err instanceof AiError) aiNotice = `${err.message} Die Angaben können manuell ergänzt werden.`;
      else {
        console.error("[import] KI-Analyse fehlgeschlagen", err);
        aiNotice = "Die KI-Analyse ist fehlgeschlagen – bitte ergänze die Angaben selbst.";
      }
    }
  }

  // Einheitliches Produktfoto: vorhandenes Shopfoto auf Weiß nach vorn, sonst per KI erzeugen
  let staged = opts.staged;
  let productPhoto: ImportResult["productPhoto"] = null;
  let photoNotice: string | null = null;
  const buffers = staged.map((s) => s.buffer).filter((b): b is Buffer => Boolean(b));
  if (opts.productPhoto !== false && buffers.length === staged.length && buffers.length > 0) {
    try {
      const plan = await planProductPhoto(buffers);
      if (plan.kind === "existing") {
        productPhoto = "existing";
        staged = [staged[plan.index], ...staged.filter((_, i) => i !== plan.index)];
      } else if (plan.kind === "generate") {
        const tree = await getCategoryTree();
        const catId = draft.fields.subcategory_id ?? draft.fields.category_id;
        const slot = slotLookup(tree).slot(draft.fields.category_id, draft.fields.subcategory_id);
        const jpeg = await generateProductPhoto(buffers[plan.sourceIndex], {
          name: draft.fields.name || opts.product?.name || "Kleidungsstück",
          category: categoryLabel(tree, catId),
          color: draft.fields.color_shade ?? draft.fields.primary_color,
          isShoes: slot === "shoes",
        });
        const st = await stageImage(supabase, userId, jpeg);
        const preview = await previewFor(supabase, userId, st.stagingId, null, st.perceptualHash);
        staged = [preview, ...staged];
        productPhoto = "generated";
      } else {
        photoNotice = plan.reason;
      }
    } catch (err) {
      if (err instanceof AiError) photoNotice = `Kein Produktfoto auf Weiß erzeugt: ${err.message}`;
      else {
        console.error("[import] Produktfoto", err);
        photoNotice = "Das Produktfoto auf Weiß konnte nicht erzeugt werden.";
      }
    }
  }

  const duplicates = await findDuplicates(supabase, {
    name: draft.fields.name || opts.product?.name || "",
    brand: draft.fields.brand,
    model: draft.fields.model,
    color: draft.fields.primary_color,
    url: draft.fields.product_url,
    hashes: opts.staged.map((s) => s.hash),
  });

  return {
    staged: staged.map(({ hash: _h, ...rest }) => {
      void _h;
      const { buffer: _b, ...s } = rest as typeof rest & { buffer?: Buffer };
      void _b;
      return s;
    }),
    draft,
    duplicates,
    aiNotice,
    warnings: opts.warnings ?? [],
    productPhoto,
    photoNotice,
  };
}

export async function previewFor(supabase: SupabaseClient, userId: string, stagingId: string, sourceUrl: string | null, hash: string) {
  const urls = await stagedUrls(supabase, userId, stagingId);
  return { stagingId, sourceUrl, hash, ...urls };
}
