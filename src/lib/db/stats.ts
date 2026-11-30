import "server-only";
import { computeStats, type StatItem, type WardrobeStats } from "@/lib/stats/stats";
import { createClient } from "@/lib/supabase/server";
import { getCategoryTree } from "./categories";
import { signImagePaths } from "./images";
import { IMAGE_COLUMNS, type ImageRow, pickImagePath } from "./image-variants";
import { addDays, todayIn } from "./planning";
import { getHomeSettings } from "./weather";

export type StatsPiece = { id: string; name: string; brand: string | null; imageUrl: string | null; price: number | null; wears: number; lastWorn: string | null };

export type StatsView = WardrobeStats & {
  today: string;
  pieces: Record<string, StatsPiece>;
  topOutfits: { id: string; name: string; wears: number }[];
};

export async function getStatsView(): Promise<StatsView> {
  const supabase = await createClient();
  const today = todayIn((await getHomeSettings()).location?.timezone);
  const [{ data: rows }, { data: wearRows }, { data: outfits }, tree] = await Promise.all([
    supabase
      .from("clothing_items")
      .select(`id, name, brand, category_id, purchase_price, purchase_date, wear_count, last_worn_on, status, created_at, clothing_images(${IMAGE_COLUMNS})`)
      .limit(3000),
    supabase.from("outfit_wear_history").select("worn_on, wear_history_items(item_id)").gte("worn_on", addDays(today, -370)).limit(5000),
    supabase.from("outfits").select("id, name, wear_count").gt("wear_count", 0).order("wear_count", { ascending: false }).limit(5),
    getCategoryTree(),
  ]);
  const names = new Map(tree.map((c) => [c.id, c.name]));
  type Row = Omit<StatItem, "category" | "purchase_price"> & { category_id: string | null; purchase_price: number | string | null; clothing_images: ImageRow[] };
  const list = (rows ?? []) as unknown as Row[];
  const items: StatItem[] = list.map((r) => ({
    id: r.id,
    name: r.name,
    brand: r.brand,
    category: r.category_id ? (names.get(r.category_id) ?? null) : null,
    purchase_price: r.purchase_price == null ? null : Number(r.purchase_price),
    purchase_date: r.purchase_date,
    wear_count: r.wear_count,
    last_worn_on: r.last_worn_on,
    status: r.status,
    created_at: r.created_at,
  }));
  const wears = ((wearRows ?? []) as { worn_on: string; wear_history_items: { item_id: string }[] }[]).map((w) => ({
    worn_on: w.worn_on,
    itemIds: w.wear_history_items.map((i) => i.item_id),
  }));
  const stats = computeStats(items, wears, today);

  const needed = new Set([
    ...stats.cpwBest.map((c) => c.id),
    ...stats.cpwWorst.map((c) => c.id),
    ...stats.neverWorn.ids.slice(0, 12),
    ...stats.dormant.ids.slice(0, 12),
    ...stats.mostWorn.map((m) => m.id),
  ]);
  const thumbs = new Map(list.filter((r) => needed.has(r.id)).map((r) => [r.id, pickImagePath(r.clothing_images, "thumbnail")]));
  const signed = await signImagePaths(supabase, [...thumbs.values()].filter((p): p is string => Boolean(p)));
  const pieces: Record<string, StatsPiece> = {};
  for (const i of items) {
    if (!needed.has(i.id)) continue;
    const p = thumbs.get(i.id);
    pieces[i.id] = { id: i.id, name: i.name, brand: i.brand, imageUrl: p ? (signed.get(p) ?? null) : null, price: i.purchase_price, wears: i.wear_count, lastWorn: i.last_worn_on };
  }
  return { ...stats, today, pieces, topOutfits: (outfits ?? []).map((o) => ({ id: o.id as string, name: o.name as string, wears: o.wear_count as number })) };
}
