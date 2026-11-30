import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { applyFilters, CATEGORY_SORT_EMBED, type WardrobeFilters } from "@/lib/wardrobe/filters";
import { type DuplicateCandidate, type DuplicateRpcRow, scoreDuplicates } from "@/lib/wardrobe/duplicates";
import { normalizeProductUrl } from "@/lib/import/url";
import { signImagePaths } from "./images";
import { currentModelImagePath, IMAGE_COLUMNS, type ImageRow, pickImagePath } from "./image-variants";
import type { ItemCard, ItemStatus, OutfitCard } from "./types";

export const PAGE_SIZE = 48;

type CardRow = {
  id: string;
  name: string;
  brand: string | null;
  primary_color: string | null;
  status: ItemStatus;
  wear_count: number;
  last_worn_on: string | null;
  created_at: string;
  is_favorite: boolean;
  category_id: string | null;
  clothing_images: ImageRow[];
};

export type WardrobeCard = ItemCard & { is_favorite: boolean; category_id: string | null };

const CARD_COLUMNS = `id, name, brand, primary_color, status, wear_count, last_worn_on, created_at, is_favorite, category_id, clothing_images(${IMAGE_COLUMNS})`;

export async function listItems(filters: WardrobeFilters, offset = 0, limit = PAGE_SIZE): Promise<{ items: WardrobeCard[]; total: number }> {
  const supabase = await createClient();
  let select = filters.tag.length ? `${CARD_COLUMNS}, clothing_tags!inner(tag_id)` : CARD_COLUMNS;
  if (filters.sort === "category") select += `, ${CATEGORY_SORT_EMBED}`;
  const base = supabase.from("clothing_items").select(select, { count: "exact" });
  const { data, count, error } = await applyFilters(base, filters).range(offset, offset + limit - 1);
  if (error) throw new Error(`Kleiderschrank konnte nicht geladen werden: ${error.message}`);
  const rows = (data ?? []) as unknown as CardRow[];
  const signed = await signImagePaths(supabase, rows.map((r) => pickImagePath(r.clothing_images, "thumbnail")).filter((p): p is string => Boolean(p)));
  return {
    total: count ?? rows.length,
    items: rows.map((r) => {
      const p = pickImagePath(r.clothing_images, "thumbnail");
      return {
        id: r.id,
        name: r.name,
        brand: r.brand,
        primary_color: r.primary_color,
        status: r.status,
        wear_count: r.wear_count,
        last_worn_on: r.last_worn_on,
        created_at: r.created_at,
        is_favorite: r.is_favorite,
        category_id: r.category_id,
        imageUrl: p ? (signed.get(p) ?? null) : null,
      };
    }),
  };
}

export type Facets = Partial<Record<"brands" | "colors" | "materials" | "fits" | "sizes" | "styles" | "occasions" | "patterns", { value: string; count: number }[]>>;

export async function getFacets(): Promise<Facets> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("wardrobe_facets");
  return (data ?? {}) as Facets;
}

export async function getTags(): Promise<{ id: string; name: string }[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("tags").select("id, name").order("name");
  return data ?? [];
}

export type ItemImage = { id: string; kind: string; isPrimary: boolean; derivedFrom: string | null; displayUrl: string | null; thumbnailUrl: string | null; originalUrl: string | null; noBackgroundUrl: string | null };

export type ItemDetail = Record<string, unknown> & {
  id: string;
  name: string;
  brand: string | null;
  status: ItemStatus;
  is_favorite: boolean;
  wear_count: number;
  purchase_price: number | null;
  currency: string;
  images: ItemImage[];
  tags: { id: string; name: string }[];
  outfits: OutfitCard[];
  statusHistory: { from_status: string | null; to_status: string; changed_at: string }[];
};

export async function getItemDetail(id: string): Promise<ItemDetail | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("clothing_items")
    .select(
      `*, clothing_images(${IMAGE_COLUMNS}), clothing_tags(tags(id, name)),
       outfit_items(outfits(id, name, is_favorite, created_at, ai_metadata, outfit_items(position, item_id, clothing_items(clothing_images(${IMAGE_COLUMNS}))))),
       clothing_status_history(from_status, to_status, changed_at)`,
    )
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;

  type OutfitJoin = { outfits: { id: string; name: string; is_favorite: boolean; created_at: string; ai_metadata: unknown; outfit_items: { position: number; item_id: string; clothing_items: { clothing_images: ImageRow[] } | null }[] } | null };
  const images = (data.clothing_images ?? []) as ImageRow[];
  const outfitRows = ((data.outfit_items ?? []) as OutfitJoin[]).map((o) => o.outfits).filter((o): o is NonNullable<OutfitJoin["outfits"]> => Boolean(o));

  const outfitThumbs = outfitRows.flatMap((o) => o.outfit_items.map((oi) => pickImagePath(oi.clothing_items?.clothing_images, "thumbnail")));
  const modelPaths = outfitRows.map((o) => currentModelImagePath(o.ai_metadata, o.outfit_items.map((oi) => oi.item_id)));
  const signed = await signImagePaths(supabase, [...images.map((i) => i.storage_path), ...[...outfitThumbs, ...modelPaths].filter((p): p is string => Boolean(p))]);

  const roots = images.filter((i) => !i.derived_from).sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order);
  const variant = (rootId: string, kind: string) => {
    const v = images.find((i) => i.derived_from === rootId && i.kind === kind);
    return v ? (signed.get(v.storage_path) ?? null) : null;
  };

  const { clothing_images: _i, clothing_tags, outfit_items: _o, clothing_status_history, ...rest } = data as Record<string, unknown>;
  void _i;
  void _o;
  return {
    ...(rest as ItemDetail),
    images: roots.map((r) => ({
      id: r.id,
      kind: r.kind,
      isPrimary: r.is_primary,
      derivedFrom: null,
      originalUrl: signed.get(r.storage_path) ?? null,
      displayUrl: variant(r.id, "display") ?? signed.get(r.storage_path) ?? null,
      thumbnailUrl: variant(r.id, "thumbnail") ?? variant(r.id, "display") ?? signed.get(r.storage_path) ?? null,
      noBackgroundUrl: variant(r.id, "no_background"),
    })),
    tags: ((clothing_tags ?? []) as { tags: { id: string; name: string } | null }[]).map((t) => t.tags).filter((t): t is { id: string; name: string } => Boolean(t)),
    outfits: outfitRows.map((o, oi) => ({
      id: o.id,
      name: o.name,
      is_favorite: o.is_favorite,
      created_at: o.created_at,
      imageUrls: [...o.outfit_items]
        .sort((a, b) => a.position - b.position)
        .map((oi) => pickImagePath(oi.clothing_items?.clothing_images, "thumbnail"))
        .map((p) => (p ? signed.get(p) : undefined))
        .filter((u): u is string => Boolean(u))
        .slice(0, 4),
      modelImageUrl: modelPaths[oi] ? (signed.get(modelPaths[oi]!) ?? null) : null,
    })),
    statusHistory: ((clothing_status_history ?? []) as ItemDetail["statusHistory"]).sort((a, b) => b.changed_at.localeCompare(a.changed_at)).slice(0, 10),
  };
}

/** Sucht mögliche Duplikate eines neuen bzw. bearbeiteten Teils. */
export async function findDuplicates(
  supabase: SupabaseClient,
  input: { name: string; brand?: string | null; model?: string | null; color?: string | null; url?: string | null; hashes?: string[]; excludeId?: string | null },
): Promise<DuplicateCandidate[]> {
  const [{ data: rows }, { data: hashes }] = await Promise.all([
    supabase.rpc("find_duplicate_candidates", {
      p_name: input.name,
      p_brand: input.brand ?? null,
      p_model: input.model ?? null,
      p_color: input.color ?? null,
      p_url: normalizeProductUrl(input.url),
      p_exclude: input.excludeId ?? null,
      p_limit: 8,
    }),
    input.hashes?.length
      ? supabase.from("clothing_images").select("item_id, perceptual_hash, clothing_items(primary_color)").eq("kind", "original").not("perceptual_hash", "is", null).limit(10000)
      : Promise.resolve({ data: [] }),
  ]);
  type HashRow = { item_id: string; perceptual_hash: string; clothing_items: { primary_color: string | null } | null };
  const imageHashes = ((hashes ?? []) as unknown as HashRow[])
    .filter((h) => h.item_id !== input.excludeId)
    .map((h) => ({ itemId: h.item_id, hash: h.perceptual_hash, color: h.clothing_items?.primary_color ?? null }));
  const candidates = scoreDuplicates((rows ?? []) as DuplicateRpcRow[], imageHashes, input.hashes ?? [], input.color ?? null);
  if (!candidates.length) return [];

  // Fehlende Namen (reine Bildtreffer) und Vorschaubilder ergänzen
  const { data: items } = await supabase
    .from("clothing_items")
    .select(`id, name, brand, clothing_images(${IMAGE_COLUMNS})`)
    .in("id", candidates.map((c) => c.id));
  const byId = new Map(((items ?? []) as { id: string; name: string; brand: string | null; clothing_images: ImageRow[] }[]).map((i) => [i.id, i]));
  const signed = await signImagePaths(
    supabase,
    [...byId.values()].map((i) => pickImagePath(i.clothing_images, "thumbnail")).filter((p): p is string => Boolean(p)),
  );
  return candidates
    .filter((c) => byId.has(c.id))
    .map((c) => {
      const item = byId.get(c.id)!;
      const p = pickImagePath(item.clothing_images, "thumbnail");
      return { ...c, name: item.name, brand: item.brand, thumbnailUrl: p ? (signed.get(p) ?? null) : null };
    });
}
