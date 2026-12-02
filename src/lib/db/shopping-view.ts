import "server-only";
import { isAiConfigured, isImageAiConfigured } from "@/lib/ai/client";
import { profileHashOf, readCapsules, wardrobeHashOf } from "@/lib/ai/capsule-wardrobe";
import { getCategoryTree } from "@/lib/db/categories";
import { signImagePaths } from "@/lib/db/images";
import { getPickerItems } from "@/lib/db/outfits";
import { getBudgetSummary } from "@/lib/db/shopping";
import { CAPSULE_SEASONS, CAPSULE_SIZES, type CapsuleGap, type CapsuleSeason, type CapsuleSize, capsuleStats, currentCapsuleSeason } from "@/lib/shopping/capsule-wardrobe";
import { personalProfileLines, toPersonalProfile } from "@/lib/style/personal";
import { createClient } from "@/lib/supabase/server";
import type { Slot } from "@/lib/outfits/slots";
import { COLORS, STYLES } from "@/lib/wardrobe/vocabulary";

export type ShoppingPiece = {
  id: string;
  name: string;
  brand: string | null;
  imageUrl: string | null;
  slot: Slot;
  categoryLabel: string | null;
  primary_color: string | null;
  formality: number | null;
  seasons: string[];
};

export type CapsulePieceView = ShoppingPiece & { role: string };
export type CapsuleGapView = CapsuleGap & { outfits: number; categoryId: string | null; subcategoryId: string | null; imageUrl: string | null };
export type CapsuleView = {
  season: CapsuleSeason;
  seasonLabel: string;
  size: CapsuleSize;
  sizeLabel: string;
  concept: string;
  palette: { base: { name: string; hex: string | null }[]; accents: { name: string; hex: string | null }[] };
  pieces: CapsulePieceView[];
  gaps: CapsuleGapView[];
  /** Teile der Capsule, die nicht mehr im Schrank sind (gelöscht oder archiviert) */
  removed: number;
  outfitsNow: number;
  outfitsComplete: number;
  createdAt: string;
  stale: { profile: boolean; wardrobe: boolean };
};

export type ShoppingView = {
  pieces: ShoppingPiece[];
  prefs: { dislikedColors: string[]; preferredColors: string[] };
  /** Abteilung laut Stilprofil (null = nicht angegeben) – bestimmt die angebotenen Arten */
  department: "men" | "women" | "all" | null;
  /** Slug → IDs der Kategorien (für Produktsuche und Wunschliste) */
  typeIds: Record<string, { categoryId: string; subcategoryId: string | null }>;
  capsule: {
    /** Saison, die gerade gilt */
    current: CapsuleSeason;
    bySeason: Partial<Record<CapsuleSeason, CapsuleView>>;
    /** Beispielbilder (Gemini) möglich */
    imagesAvailable: boolean;
  };
  aiAvailable: boolean;
  budgetLeft: number | null;
  /** Titel bereits gemerkter Ideen */
  wishlisted: string[];
  wishlistOpen: number;
};

export async function getShoppingView(): Promise<ShoppingView> {
  const supabase = await createClient();
  const [items, tree, { data: style }, stored, { data: recs }, { count: wishlistOpen }] = await Promise.all([
    getPickerItems(),
    getCategoryTree(),
    supabase.from("style_preferences").select("*").maybeSingle(),
    readCapsules(),
    supabase.from("shopping_recommendations").select("title").eq("status", "wishlisted"),
    supabase.from("wishlist_items").select("id", { count: "exact", head: true }).eq("status", "open"),
  ]);
  const row = (style ?? {}) as Record<string, unknown>;
  const strs = (k: string) => (Array.isArray(row[k]) ? (row[k] as string[]) : []);
  const dislikedColors = strs("disliked_colors");
  const preferredColors = strs("preferred_colors");

  const typeIds: ShoppingView["typeIds"] = {};
  for (const p of tree) {
    if (!p.isCustom) typeIds[p.slug] = { categoryId: p.id, subcategoryId: null };
    for (const c of p.children) if (c.user_id === null) typeIds[c.slug] = { categoryId: p.id, subcategoryId: c.id };
  }

  const active = items.filter((i) => i.status !== "archived");
  const pieces: ShoppingPiece[] = active.map((i) => ({ id: i.id, name: i.name, brand: i.brand, imageUrl: i.imageUrl, slot: i.slot, categoryLabel: i.categoryLabel, primary_color: i.primary_color, formality: i.formality, seasons: i.seasons }));
  const byId = new Map(pieces.map((p) => [p.id, p]));
  const profileHash = profileHashOf(capsuleProfileLines(row));
  const swatch = (name: string) => ({ name, hex: COLORS[name] ?? null });

  const gapImages = await signImagePaths(supabase, (["cold", "warm"] as const).flatMap((k) => (stored[k]?.missing ?? []).map((g) => g.image ?? "")));
  const bySeason: ShoppingView["capsule"]["bySeason"] = {};
  for (const season of ["cold", "warm"] as const) {
    const c = stored[season];
    if (!c) continue;
    const kept = c.keep.flatMap((k) => {
      const p = byId.get(k.id);
      return p ? [{ ...p, role: k.role }] : [];
    });
    const stats = capsuleStats(kept, c.missing, season);
    bySeason[season] = {
      season,
      seasonLabel: CAPSULE_SEASONS[season].label,
      size: c.size,
      sizeLabel: CAPSULE_SIZES[c.size]?.label ?? c.size,
      concept: c.concept,
      palette: { base: c.palette.base.map(swatch), accents: c.palette.accents.map(swatch) },
      pieces: kept,
      gaps: c.missing.map((g) => {
        const ids = typeIds[g.type] ?? typeIds[g.category] ?? null;
        return { ...g, outfits: stats.perGap[g.key] ?? 0, categoryId: ids?.categoryId ?? null, subcategoryId: ids?.subcategoryId ?? null, imageUrl: g.image ? (gapImages.get(g.image) ?? null) : null };
      }),
      removed: c.keep.length - kept.length,
      outfitsNow: stats.outfitsNow,
      outfitsComplete: stats.outfitsComplete,
      createdAt: c.createdAt,
      stale: { profile: c.profileHash !== profileHash, wardrobe: c.wardrobeHash !== wardrobeHashOf(active, season) },
    };
  }

  const budget = await getBudgetSummary();

  return {
    pieces,
    prefs: { dislikedColors, preferredColors },
    department: style?.department === "men" || style?.department === "women" || style?.department === "all" ? style.department : null,
    typeIds,
    capsule: { current: currentCapsuleSeason(), bySeason, imagesAvailable: isImageAiConfigured() },
    aiAvailable: isAiConfigured(),
    budgetLeft: budget.amount != null ? budget.amount - budget.spent : null,
    wishlisted: (recs ?? []).map((r) => r.title as string),
    wishlistOpen: wishlistOpen ?? 0,
  };
}

/** Profilzeilen für die Capsule (auch für den Fingerabdruck „Profil geändert?“). */
export function capsuleProfileLines(row: Record<string, unknown>): string[] {
  const personal = toPersonalProfile(row);
  const strs = (k: string) => (Array.isArray(row[k]) ? (row[k] as string[]) : []);
  const weights = (row.style_weights ?? {}) as Record<string, number>;
  const lines = personalProfileLines(personal);
  const styles = Object.entries(weights).filter(([, w]) => w > 0).map(([k, w]) => `${STYLES[k as keyof typeof STYLES] ?? k} (${w >= 1 ? "stark" : "etwas"})`);
  if (styles.length) lines.push(`Stilrichtungen: ${styles.join(", ")}`);
  if (strs("preferred_colors").length) lines.push(`Lieblingsfarben: ${strs("preferred_colors").join(", ")}`);
  if (strs("disliked_colors").length) lines.push(`Unbeliebte Farben: ${strs("disliked_colors").join(", ")}`);
  if (strs("work_occasions").length) lines.push(`Berufliche Anlässe: ${strs("work_occasions").join(", ")}`);
  if (strs("private_occasions").length) lines.push(`Private Anlässe: ${strs("private_occasions").join(", ")}`);
  if (typeof row.general_notes === "string" && row.general_notes.trim()) lines.push(`Notizen: ${row.general_notes.replace(/[<>]/g, " ").slice(0, 600)}`);
  return lines;
}
