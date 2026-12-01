import "server-only";
import { type CatalogItem } from "@/lib/outfits/catalog";
import { resolveSlot, type Slot, sortBySlot } from "@/lib/outfits/slots";
import { createClient } from "@/lib/supabase/server";
import { type CategoryNode, getCategoryTree } from "./categories";
import { signImagePaths } from "./images";
import { currentModelImagePath, IMAGE_COLUMNS, type ImageRow, pickImagePath } from "./image-variants";
import type { ItemStatus, OutfitCard } from "./types";

/** Schlägt den Slot eines Teils über seine (Unter-)Kategorie nach. */
export function slotLookup(tree: CategoryNode[]) {
  const slots = new Map<string, string | null>();
  const labels = new Map<string, string>();
  const slugs = new Map<string, string>();
  for (const p of tree) {
    slots.set(p.id, p.default_slot);
    labels.set(p.id, p.name);
    slugs.set(p.id, p.slug);
    for (const c of p.children) {
      slots.set(c.id, c.default_slot ?? p.default_slot);
      labels.set(c.id, `${p.name} › ${c.name}`);
      slugs.set(c.id, c.slug);
    }
  }
  return {
    slot: (categoryId: string | null, subcategoryId: string | null): Slot =>
      resolveSlot(subcategoryId ? slots.get(subcategoryId) : null, categoryId ? slots.get(categoryId) : null),
    label: (categoryId: string | null, subcategoryId: string | null) =>
      (subcategoryId && labels.get(subcategoryId)) || (categoryId && labels.get(categoryId)) || null,
    /** Art des Teils als Slug (Unterkategorie, sonst Hauptkategorie), z. B. „chinos“ */
    slug: (categoryId: string | null, subcategoryId: string | null) =>
      (subcategoryId && slugs.get(subcategoryId)) || (categoryId && slugs.get(categoryId)) || null,
  };
}

// ---------------------------------------------------------------------------
// Teile für Editor und Generator
// ---------------------------------------------------------------------------

export type PickerItem = CatalogItem & {
  status: ItemStatus;
  /** Slug der Unter- bzw. Hauptkategorie (für die Grundgarderobe) */
  typeSlug: string | null;
  imageUrl: string | null;
  category_id: string | null;
};

const PICKER_COLUMNS = `id, name, brand, category_id, subcategory_id, primary_color, color_shade, secondary_colors, pattern,
  materials, fit, styles, formality, occasions, seasons, temp_min_c, temp_max_c, is_favorite, wear_count, last_worn_on,
  status, clothing_images(${IMAGE_COLUMNS})`;

type PickerRow = Omit<PickerItem, "slot" | "categoryLabel" | "imageUrl" | "typeSlug"> & {
  subcategory_id: string | null;
  clothing_images: ImageRow[];
};

/** Alle nicht archivierten Teile mit Slot, Kategorie und Vorschaubild. */
export async function getPickerItems(options: { onlyIds?: string[]; withImages?: boolean } = {}): Promise<PickerItem[]> {
  const supabase = await createClient();
  let query = supabase.from("clothing_items").select(PICKER_COLUMNS).neq("status", "archived").order("created_at", { ascending: false }).limit(2000);
  if (options.onlyIds) query = query.in("id", options.onlyIds.length ? options.onlyIds : ["00000000-0000-0000-0000-000000000000"]);
  const [{ data }, tree] = await Promise.all([query, getCategoryTree()]);
  const rows = (data ?? []) as unknown as PickerRow[];
  const lookup = slotLookup(tree);
  const thumbs = rows.map((r) => pickImagePath(r.clothing_images, "thumbnail"));
  const signed = options.withImages === false ? new Map<string, string>() : await signImagePaths(supabase, thumbs.filter((p): p is string => Boolean(p)));
  return rows.map(({ clothing_images: _imgs, subcategory_id, ...r }, i) => {
    void _imgs;
    return {
      ...r,
      secondary_colors: r.secondary_colors ?? [],
      materials: r.materials ?? [],
      styles: r.styles ?? [],
      occasions: r.occasions ?? [],
      seasons: r.seasons ?? [],
      slot: lookup.slot(r.category_id, subcategory_id),
      categoryLabel: lookup.label(r.category_id, subcategory_id),
      typeSlug: lookup.slug(r.category_id, subcategory_id),
      imageUrl: thumbs[i] ? (signed.get(thumbs[i]!) ?? null) : null,
    };
  });
}

// ---------------------------------------------------------------------------
// Outfits
// ---------------------------------------------------------------------------

export type CollectionRow = { id: string; name: string; sort_order: number; count: number };

export async function getCollections(): Promise<CollectionRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("outfit_collections")
    .select("id, name, sort_order, outfit_collection_items(count)")
    .order("sort_order")
    .order("name");
  return (data ?? []).map((c) => ({
    id: c.id as string,
    name: c.name as string,
    sort_order: c.sort_order as number,
    count: ((c.outfit_collection_items as { count: number }[] | null)?.[0]?.count ?? 0) as number,
  }));
}

type OutfitListRow = {
  id: string;
  name: string;
  is_favorite: boolean;
  created_at: string;
  occasions: string[] | null;
  ai_metadata: unknown;
  outfit_items: { position: number; slot: string; item_id: string; clothing_items: { clothing_images: ImageRow[] } | null }[];
};

export type OutfitListFilter = { collection?: string; favorite?: boolean; q?: string };

export async function listOutfits(filter: OutfitListFilter = {}): Promise<OutfitCard[]> {
  const supabase = await createClient();
  const join = filter.collection ? ", outfit_collection_items!inner(collection_id)" : "";
  let query = supabase
    .from("outfits")
    .select(`id, name, is_favorite, created_at, occasions, ai_metadata, outfit_items(position, slot, item_id, clothing_items(clothing_images(${IMAGE_COLUMNS})))${join}`)
    .order("created_at", { ascending: false })
    .limit(300);
  if (filter.collection) query = query.eq("outfit_collection_items.collection_id", filter.collection);
  if (filter.favorite) query = query.eq("is_favorite", true);
  if (filter.q) query = query.ilike("name", `%${filter.q.replace(/[%_\\]/g, (m) => `\\${m}`)}%`);
  const { data } = await query;
  const rows = (data ?? []) as unknown as OutfitListRow[];
  const paths = rows.flatMap((o) => o.outfit_items.map((oi) => pickImagePath(oi.clothing_items?.clothing_images, "thumbnail")));
  const modelPaths = rows.map((o) => currentModelImagePath(o.ai_metadata, o.outfit_items.map((oi) => oi.item_id)));
  const signed = await signImagePaths(supabase, [...paths, ...modelPaths].filter((p): p is string => Boolean(p)));
  return rows.map((o, idx) => ({
    id: o.id,
    name: o.name,
    is_favorite: o.is_favorite,
    created_at: o.created_at,
    imageUrls: sortBySlot(o.outfit_items.map((oi) => ({ ...oi, slot: oi.slot as Slot })))
      .map((oi) => pickImagePath(oi.clothing_items?.clothing_images, "thumbnail"))
      .map((p) => (p ? signed.get(p) : undefined))
      .filter((u): u is string => Boolean(u))
      .slice(0, 4),
    modelImageUrl: modelPaths[idx] ? (signed.get(modelPaths[idx]!) ?? null) : null,
    occasions: o.occasions ?? [],
  }));
}

export type OutfitItemView = {
  itemId: string;
  slot: Slot;
  position: number;
  name: string;
  brand: string | null;
  status: ItemStatus;
  primary_color: string | null;
  imageUrl: string | null;
  thumbnailUrl: string | null;
};

export type OutfitDetail = {
  id: string;
  name: string;
  description: string | null;
  rationale: string | null;
  styles: string[];
  occasions: string[];
  seasons: string[];
  temp_min_c: number | null;
  temp_max_c: number | null;
  formality: number | null;
  source: string;
  is_favorite: boolean;
  rating: number | null;
  notes: string | null;
  wear_count: number;
  last_worn_on: string | null;
  ai_metadata: Record<string, unknown>;
  created_at: string;
  items: OutfitItemView[];
  collectionIds: string[];
  wearHistory: { id: string; worn_on: string; notes: string | null }[];
};

export async function getOutfitDetail(id: string): Promise<OutfitDetail | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("outfits")
    .select(
      `id, name, description, rationale, styles, occasions, seasons, temp_min_c, temp_max_c, formality, source, is_favorite,
       rating, notes, wear_count, last_worn_on, ai_metadata, created_at,
       outfit_items(item_id, slot, position, clothing_items(id, name, brand, status, primary_color, clothing_images(${IMAGE_COLUMNS}))),
       outfit_collection_items(collection_id),
       outfit_wear_history(id, worn_on, notes)`,
    )
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;

  type Join = {
    item_id: string;
    slot: string;
    position: number;
    clothing_items: { id: string; name: string; brand: string | null; status: ItemStatus; primary_color: string | null; clothing_images: ImageRow[] } | null;
  };
  const joins = ((data.outfit_items ?? []) as unknown as Join[]).filter((j) => j.clothing_items);
  const display = joins.map((j) => pickImagePath(j.clothing_items!.clothing_images, "display"));
  const thumbs = joins.map((j) => pickImagePath(j.clothing_items!.clothing_images, "thumbnail"));
  const signed = await signImagePaths(supabase, [...display, ...thumbs].filter((p): p is string => Boolean(p)));

  const items: OutfitItemView[] = sortBySlot(
    joins.map((j, i) => ({
      itemId: j.item_id,
      slot: j.slot as Slot,
      position: j.position,
      name: j.clothing_items!.name,
      brand: j.clothing_items!.brand,
      status: j.clothing_items!.status,
      primary_color: j.clothing_items!.primary_color,
      imageUrl: display[i] ? (signed.get(display[i]!) ?? null) : null,
      thumbnailUrl: thumbs[i] ? (signed.get(thumbs[i]!) ?? null) : null,
    })),
  );

  const { outfit_items: _oi, outfit_collection_items, outfit_wear_history, ...rest } = data as Record<string, unknown>;
  void _oi;
  return {
    ...(rest as Omit<OutfitDetail, "items" | "collectionIds" | "wearHistory">),
    items,
    collectionIds: ((outfit_collection_items ?? []) as { collection_id: string }[]).map((c) => c.collection_id),
    wearHistory: ((outfit_wear_history ?? []) as OutfitDetail["wearHistory"]).sort((a, b) => b.worn_on.localeCompare(a.worn_on)).slice(0, 20),
  };
}

/** Nur die für den Editor nötigen (serialisierbaren) Felder. */
export function toEditorItem(i: PickerItem) {
  return {
    id: i.id,
    name: i.name,
    brand: i.brand,
    slot: i.slot,
    categoryLabel: i.categoryLabel,
    primary_color: i.primary_color,
    status: i.status,
    imageUrl: i.imageUrl,
  };
}
