import "server-only";
import { createClient } from "@/lib/supabase/server";
import { signImagePaths } from "./images";
import { currentModelImagePath, IMAGE_COLUMNS, type ImageRow, pickImagePath } from "./image-variants";
import type { ItemCard, ItemStatus, OutfitCard } from "./types";

type ItemRow = {
  id: string;
  name: string;
  brand: string | null;
  primary_color: string | null;
  status: ItemStatus;
  wear_count: number;
  last_worn_on: string | null;
  created_at: string;
  clothing_images: ImageRow[];
};

type OutfitRow = {
  id: string;
  name: string;
  is_favorite: boolean;
  created_at: string;
  ai_metadata: unknown;
  outfit_items: { position: number; item_id: string; clothing_items: { clothing_images: ImageRow[] } | null }[];
};

const ITEM_SELECT =
  `id, name, brand, primary_color, status, wear_count, last_worn_on, created_at, clothing_images(${IMAGE_COLUMNS})`;
const OUTFIT_SELECT =
  `id, name, is_favorite, created_at, ai_metadata, outfit_items(position, item_id, clothing_items(clothing_images(${IMAGE_COLUMNS})))`;

const primaryPath = (images: ImageRow[] | undefined) => pickImagePath(images, "thumbnail");

export type DashboardData = {
  counts: { items: number; available: number; outfits: number; favorites: number; neverWorn: number; laundry: number };
  recentItems: ItemCard[];
  rarelyWorn: ItemCard[];
  recentOutfits: OutfitCard[];
  favoriteOutfits: OutfitCard[];
  upcoming: { id: string; entry_date: string; occasion: string | null; outfitName: string | null }[];
};

export async function getDashboardData(): Promise<DashboardData> {
  const supabase = await createClient();
  const today = new Date().toISOString().slice(0, 10);
  const notArchived = "archived";

  const [items, available, outfits, favorites, neverWorn, recentItems, rarelyWorn, recentOutfits, favoriteOutfits, upcoming, laundry] =
    await Promise.all([
      supabase.from("clothing_items").select("id", { count: "exact", head: true }).neq("status", notArchived),
      supabase.from("clothing_items").select("id", { count: "exact", head: true }).eq("status", "available"),
      supabase.from("outfits").select("id", { count: "exact", head: true }),
      supabase.from("outfits").select("id", { count: "exact", head: true }).eq("is_favorite", true),
      supabase.from("clothing_items").select("id", { count: "exact", head: true }).neq("status", notArchived).eq("wear_count", 0),
      supabase.from("clothing_items").select(ITEM_SELECT).neq("status", notArchived).order("created_at", { ascending: false }).limit(8),
      // Selten getragen: zuerst nie getragene, dann am längsten nicht getragene (nur Teile, die älter als 30 Tage sind)
      supabase
        .from("clothing_items")
        .select(ITEM_SELECT)
        .eq("status", "available")
        .lt("created_at", new Date(Date.now() - 30 * 864e5).toISOString())
        .order("wear_count", { ascending: true })
        .order("last_worn_on", { ascending: true, nullsFirst: true })
        .limit(4),
      supabase.from("outfits").select(OUTFIT_SELECT).order("created_at", { ascending: false }).limit(4),
      supabase.from("outfits").select(OUTFIT_SELECT).eq("is_favorite", true).order("updated_at", { ascending: false }).limit(4),
      supabase
        .from("calendar_entries")
        .select("id, entry_date, occasion, outfits(name)")
        .eq("status", "planned")
        .gte("entry_date", today)
        .order("entry_date", { ascending: true })
        .limit(5),
      supabase.from("clothing_items").select("id", { count: "exact", head: true }).in("status", ["laundry", "dry_cleaning"]),
    ]);

  const itemRows = [...((recentItems.data ?? []) as ItemRow[]), ...((rarelyWorn.data ?? []) as ItemRow[])];
  const outfitRows = [...((recentOutfits.data ?? []) as unknown as OutfitRow[]), ...((favoriteOutfits.data ?? []) as unknown as OutfitRow[])];

  const paths = [
    ...itemRows.map((r) => primaryPath(r.clothing_images)),
    ...outfitRows.flatMap((o) => o.outfit_items.map((oi) => primaryPath(oi.clothing_items?.clothing_images))),
    ...outfitRows.map((o) => currentModelImagePath(o.ai_metadata, o.outfit_items.map((oi) => oi.item_id))),
  ].filter((p): p is string => Boolean(p));
  const signed = await signImagePaths(supabase, paths);

  const toItem = (r: ItemRow): ItemCard => {
    const p = primaryPath(r.clothing_images);
    return {
      id: r.id,
      name: r.name,
      brand: r.brand,
      primary_color: r.primary_color,
      status: r.status,
      wear_count: r.wear_count,
      last_worn_on: r.last_worn_on,
      created_at: r.created_at,
      imageUrl: p ? (signed.get(p) ?? null) : null,
    };
  };
  const toOutfit = (o: OutfitRow): OutfitCard => ({
    id: o.id,
    name: o.name,
    is_favorite: o.is_favorite,
    created_at: o.created_at,
    imageUrls: [...o.outfit_items]
      .sort((a, b) => a.position - b.position)
      .map((oi) => primaryPath(oi.clothing_items?.clothing_images))
      .map((p) => (p ? signed.get(p) : undefined))
      .filter((u): u is string => Boolean(u))
      .slice(0, 4),
    modelImageUrl: (() => {
      const mp = currentModelImagePath(o.ai_metadata, o.outfit_items.map((oi) => oi.item_id));
      return mp ? (signed.get(mp) ?? null) : null;
    })(),
  });

  return {
    counts: {
      items: items.count ?? 0,
      available: available.count ?? 0,
      outfits: outfits.count ?? 0,
      favorites: favorites.count ?? 0,
      neverWorn: neverWorn.count ?? 0,
      laundry: laundry.count ?? 0,
    },
    recentItems: ((recentItems.data ?? []) as ItemRow[]).map(toItem),
    rarelyWorn: ((rarelyWorn.data ?? []) as ItemRow[]).map(toItem),
    recentOutfits: ((recentOutfits.data ?? []) as unknown as OutfitRow[]).map(toOutfit),
    favoriteOutfits: ((favoriteOutfits.data ?? []) as unknown as OutfitRow[]).map(toOutfit),
    upcoming: ((upcoming.data ?? []) as unknown as { id: string; entry_date: string; occasion: string | null; outfits: { name: string } | null }[]).map(
      (e) => ({ id: e.id, entry_date: e.entry_date, occasion: e.occasion, outfitName: e.outfits?.name ?? null }),
    ),
  };
}
