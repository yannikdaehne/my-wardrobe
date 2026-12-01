import "server-only";
import { isAiConfigured } from "@/lib/ai/client";
import { readTuning, tuningHash } from "@/lib/ai/capsule";
import { getCategoryTree } from "@/lib/db/categories";
import { getPickerItems } from "@/lib/db/outfits";
import { getBudgetSummary } from "@/lib/db/shopping";
import { applyTuning, buildCapsule, type CapsuleEntry, type CapsuleItem, matchCapsule, validateTuning } from "@/lib/shopping/capsule";
import { seasonFocus, type SeasonKey } from "@/lib/shopping/season";
import { DRESS_CODES, DEPARTMENTS, personalProfileLines, toPersonalProfile } from "@/lib/style/personal";
import { createClient } from "@/lib/supabase/server";
import type { Slot } from "@/lib/outfits/slots";
import { STYLES } from "@/lib/wardrobe/vocabulary";

const SEASON_WORD: Record<SeasonKey, string> = { spring: "Frühling", summer: "Sommer", autumn: "Herbst", winter: "Winter" };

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

export type CapsuleEntryView = {
  key: string;
  label: string;
  because: string;
  reason: CapsuleItem["reason"];
  quantity: number;
  haveIds: string[];
  missing: number;
  outfits: number;
  color: string | null;
  formality: number;
  seasonsText: string;
  categoryId: string | null;
  subcategoryId: string | null;
};

export type ShoppingView = {
  pieces: ShoppingPiece[];
  prefs: { dislikedColors: string[]; preferredColors: string[] };
  /** Slug → IDs der Kategorien (für Produktsuche und Wunschliste) */
  typeIds: Record<string, { categoryId: string; subcategoryId: string | null }>;
  capsule: {
    now: CapsuleEntryView[];
    later: CapsuleEntryView[];
    present: CapsuleEntryView[];
    totalUnits: number;
    haveUnits: number;
    /** Wofür die Liste gilt, z. B. „Herrenmode · Business Casual · Old Money · Wandern“ */
    basis: string;
    seasonText: string;
    tuning: { state: "none" | "applied" | "stale"; note: string | null; createdAt: string | null; changes: number };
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
    readTuning(),
    supabase.from("shopping_recommendations").select("title").eq("status", "wishlisted"),
    supabase.from("wishlist_items").select("id", { count: "exact", head: true }).eq("status", "open"),
  ]);
  const row = (style ?? {}) as Record<string, unknown>;
  const personal = toPersonalProfile(row);
  const strs = (k: string) => (Array.isArray(row[k]) ? (row[k] as string[]) : []);
  const weights = (row.style_weights ?? {}) as Record<string, number>;
  const styles = Object.entries(weights).filter(([, w]) => w >= 0.5).map(([k]) => k);
  const dislikedColors = strs("disliked_colors");
  const preferredColors = strs("preferred_colors");

  const base = buildCapsule({
    department: personal.department,
    dressCode: personal.dress_code,
    dressCodeLabel: personal.dress_code ? DRESS_CODES[personal.dress_code].label : null,
    styles,
    hobbies: personal.hobbies,
    dislikedColors,
    preferredColors,
  });

  // KI-Anpassung nur anwenden, wenn sie zur aktuellen Liste passt; veraltet, wenn sich das Profil geändert hat
  const lines = capsuleProfileLines(row);
  let capsuleItems = base;
  let tuningState: ShoppingView["capsule"]["tuning"] = { state: "none", note: null, createdAt: null, changes: 0 };
  if (stored && !validateTuning(stored.tuning, base, dislikedColors)) {
    capsuleItems = applyTuning(base, stored.tuning);
    const t = stored.tuning;
    tuningState = {
      state: stored.profileHash === tuningHash(lines, base) ? "applied" : "stale",
      note: t.note,
      createdAt: stored.createdAt,
      changes: t.add.length + t.remove.length + t.quantity.length,
    };
  } else if (stored) tuningState = { state: "stale", note: null, createdAt: stored.createdAt, changes: 0 };

  const focus = seasonFocus();
  const status = matchCapsule(
    capsuleItems,
    items.map((i) => ({ id: i.id, name: i.name, typeSlug: i.typeSlug, slot: i.slot, categoryLabel: i.categoryLabel, primary_color: i.primary_color, formality: i.formality, seasons: i.seasons })),
    focus,
  );

  const typeIds: ShoppingView["typeIds"] = {};
  for (const p of tree) {
    if (!p.isCustom) typeIds[p.slug] = { categoryId: p.id, subcategoryId: null };
    for (const c of p.children) if (c.user_id === null) typeIds[c.slug] = { categoryId: p.id, subcategoryId: c.id };
  }

  const view = (e: CapsuleEntry): CapsuleEntryView => {
    const ids = typeIds[e.item.idea.subcategory ?? ""] ?? typeIds[e.item.idea.category] ?? null;
    return {
      key: e.item.key,
      label: e.item.label,
      because: e.item.because,
      reason: e.item.reason,
      quantity: e.item.quantity,
      haveIds: e.have,
      missing: e.missing,
      outfits: e.outfits,
      color: e.item.idea.color,
      formality: Math.round((e.item.formality[0] + e.item.formality[1]) / 2),
      seasonsText: e.item.seasons.length ? e.item.seasons.map((s) => SEASON_WORD[s]).join(", ") : "ganzjährig",
      categoryId: ids?.categoryId ?? null,
      subcategoryId: ids?.subcategoryId ?? null,
    };
  };

  const budget = await getBudgetSummary();
  const basis = [
    personal.department ? DEPARTMENTS[personal.department] : "Herrenmode",
    personal.dress_code && personal.dress_code !== "none" ? DRESS_CODES[personal.dress_code].label : null,
    ...styles.slice(0, 2).map((s) => STYLES[s as keyof typeof STYLES] ?? s),
    ...personal.hobbies.slice(0, 3),
  ].filter(Boolean);

  return {
    pieces: items
      .filter((i) => i.status !== "archived")
      .map((i) => ({ id: i.id, name: i.name, brand: i.brand, imageUrl: i.imageUrl, slot: i.slot, categoryLabel: i.categoryLabel, primary_color: i.primary_color, formality: i.formality, seasons: i.seasons })),
    prefs: { dislikedColors, preferredColors },
    typeIds,
    capsule: {
      now: status.missingNow.map(view),
      later: status.missingLater.map(view),
      present: status.present.map(view),
      totalUnits: status.totalUnits,
      haveUnits: status.haveUnits,
      basis: basis.join(" · "),
      seasonText: focus.upcoming ? `${SEASON_WORD[focus.current]} und ${SEASON_WORD[focus.upcoming.season]}` : SEASON_WORD[focus.current],
      tuning: tuningState,
    },
    aiAvailable: isAiConfigured(),
    budgetLeft: budget.amount != null ? budget.amount - budget.spent : null,
    wishlisted: (recs ?? []).map((r) => r.title as string),
    wishlistOpen: wishlistOpen ?? 0,
  };
}

/** Profilzeilen für die KI-Anpassung (auch für den Fingerabdruck „Profil geändert?“). */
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
