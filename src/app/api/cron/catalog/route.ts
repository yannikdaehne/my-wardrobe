import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { parseFeedConfig } from "@/lib/catalog/config";
import { type FeedImportResult, importFeed, removeUnconfiguredFeeds } from "@/lib/catalog/import";
import { getServerEnv } from "@/lib/env.server";

export const runtime = "nodejs";
export const maxDuration = 300;

/** Nach dieser Zeit wird kein weiterer Feed mehr begonnen (Rest beim nächsten Lauf). */
const START_BUDGET_MS = 200_000;

function authorized(request: NextRequest): boolean {
  const { CRON_SECRET } = getServerEnv();
  if (!CRON_SECRET) return false;
  const got = Buffer.from(request.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${CRON_SECRET}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

/**
 * Täglicher Katalog-Import (Vercel Cron): liest die Händler-Feeds aus CATALOG_FEEDS ein.
 * Ohne konfigurierte Feeds passiert nichts. Nur mit CRON_SECRET aufrufbar.
 * Optional ?feed=<id> für einen einzelnen Feed (z. B. nach dem Einrichten).
 */
export async function GET(request: NextRequest) {
  if (!authorized(request)) return NextResponse.json({ error: "Nicht berechtigt" }, { status: 401 });
  const { feeds, errors } = parseFeedConfig(getServerEnv().CATALOG_FEEDS);
  if (!feeds.length) return NextResponse.json({ feeds: 0, errors });
  const only = request.nextUrl.searchParams.get("feed");
  const selected = only ? feeds.filter((f) => f.id === only) : feeds;

  const started = Date.now();
  const results: FeedImportResult[] = [];
  const postponed: string[] = [];
  for (const feed of selected) {
    if (Date.now() - started > START_BUDGET_MS) {
      postponed.push(feed.id);
      continue;
    }
    results.push(await importFeed(feed));
  }
  // Nur bei fehlerfreier Konfiguration aufräumen (sonst würde ein Tippfehler einen Feed löschen)
  const removedFeeds = only || errors.length ? 0 : await removeUnconfiguredFeeds(feeds.map((f) => f.id));
  return NextResponse.json({ results, postponed, removedFeeds, errors });
}
