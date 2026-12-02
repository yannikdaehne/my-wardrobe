import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { CatalogCollector, mapRecord, type CatalogProduct } from "./feed";
import type { FeedConfig } from "./config";
import { readFeed } from "./read";

const BATCH = 500;
const DOWNLOAD_TIMEOUT_MS = 180_000;

export type FeedImportResult = { id: string; ok: boolean; rows: number; products: number; skipped: number; removed: number; error?: string; ms: number };

const toDbRow = (feedId: string, p: CatalogProduct, seenAt: string) => ({
  feed_id: feedId,
  external_id: p.externalId,
  merchant: p.merchant,
  brand: p.brand,
  name: p.name,
  description: p.description,
  url: p.url,
  product_url: p.productUrl,
  image_url: p.imageUrl,
  price: p.price,
  old_price: p.oldPrice,
  currency: p.currency,
  category: p.category,
  color: p.color,
  sizes: p.sizes,
  gender: p.gender,
  in_stock: p.inStock,
  seen_at: seenAt,
});

/**
 * Einen Feed einlesen: herunterladen (Link aus der Server-Konfiguration, nur https), Mode für Erwachsene
 * herausfiltern, Größenvarianten zusammenfassen, in den Katalog schreiben und nicht mehr enthaltene Artikel
 * entfernen. Schlägt der Download fehl, bleibt der alte Stand stehen – die Suche zeigt ihn nach 48 Stunden
 * nicht mehr an (search_catalog prüft last_imported_at).
 * Nutzt den Admin-Client nur für die Katalogtabellen (keine Nutzerdaten).
 */
export async function importFeed(feed: FeedConfig): Promise<FeedImportResult> {
  const started = Date.now();
  const runAt = new Date(started).toISOString();
  const admin = createAdminClient();
  const fail = async (error: string, c?: CatalogCollector): Promise<FeedImportResult> => {
    await admin.from("catalog_feeds").update({ last_error: error.slice(0, 500), updated_at: new Date().toISOString() }).eq("id", feed.id);
    return { id: feed.id, ok: false, rows: c?.rows ?? 0, products: 0, skipped: c?.skipped ?? 0, removed: 0, error, ms: Date.now() - started };
  };

  const { error: upsertErr } = await admin
    .from("catalog_feeds")
    .upsert({ id: feed.id, network: feed.id.split(":")[0], merchant: feed.merchant, updated_at: runAt }, { onConflict: "id", ignoreDuplicates: false });
  if (upsertErr) return { id: feed.id, ok: false, rows: 0, products: 0, skipped: 0, removed: 0, error: "Feed-Eintrag nicht speicherbar", ms: Date.now() - started };

  const collector = new CatalogCollector(feed.max ?? 150_000);
  try {
    const res = await fetch(feed.url, { redirect: "follow", signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS), headers: { "accept-encoding": "gzip" } });
    if (!res.ok || !res.body) return fail(`Download fehlgeschlagen (HTTP ${res.status})`);
    if (!new URL(res.url || feed.url).protocol.startsWith("https")) return fail("Weiterleitung auf unsichere Adresse");
    for await (const record of readFeed(res.body, feed.format)) collector.add(record ? mapRecord(record, { merchant: feed.merchant }) : null);
  } catch (err) {
    return fail(`Feed nicht lesbar: ${(err as Error).message}`, collector);
  }
  // Ein (fast) leerer Feed ist eher ein Fehler beim Netzwerk als ein leeres Sortiment: alten Stand behalten
  if (collector.products.size === 0) return fail(`Keine Modeartikel im Feed (${collector.rows} Zeilen gelesen)`, collector);

  const rows = [...collector.products.values()].map((p) => toDbRow(feed.id, p, runAt));
  for (let i = 0; i < rows.length; i += BATCH) {
    const { error } = await admin.from("catalog_products").upsert(rows.slice(i, i + BATCH), { onConflict: "feed_id,external_id" });
    if (error) return fail(`Speichern fehlgeschlagen: ${error.message}`, collector);
  }
  const { count: removed } = await admin.from("catalog_products").delete({ count: "exact" }).eq("feed_id", feed.id).lt("seen_at", runAt);
  await admin
    .from("catalog_feeds")
    .update({ last_imported_at: runAt, product_count: rows.length, last_error: null, updated_at: new Date().toISOString() })
    .eq("id", feed.id);
  return { id: feed.id, ok: true, rows: collector.rows, products: rows.length, skipped: collector.skipped, removed: removed ?? 0, ms: Date.now() - started };
}

/** Feeds, die nicht mehr konfiguriert sind, samt Artikeln entfernen. */
export async function removeUnconfiguredFeeds(keep: string[]): Promise<number> {
  const admin = createAdminClient();
  const { data } = await admin.from("catalog_feeds").select("id");
  const old = (data ?? []).map((r) => r.id as string).filter((id) => !keep.includes(id));
  if (old.length) await admin.from("catalog_feeds").delete().in("id", old);
  return old.length;
}
