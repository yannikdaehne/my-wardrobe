import "server-only";
import { createClient } from "@/lib/supabase/server";
import { addChecks, type HostStats, hostHints, shopHintBlock } from "@/lib/shopping/host-stats";
import type { StockStatus } from "@/lib/shopping/stock";

/** Zähler „welche Shops lassen sich prüfen“ – je Nutzer im analysis_cache (RLS), ohne Ablauf. */
const FEATURE = "shop_hosts";
const KEY = "stats";

async function read(): Promise<HostStats> {
  const supabase = await createClient();
  const { data } = await supabase.from("analysis_cache").select("result").eq("feature", FEATURE).eq("cache_key", KEY).maybeSingle();
  const r = data?.result;
  return r && typeof r === "object" && !Array.isArray(r) ? (r as HostStats) : {};
}

/** Prompt-Abschnitt mit bevorzugten und zu meidenden Shops. */
export async function shopHintsForPrompt(): Promise<string> {
  return shopHintBlock(hostHints(await read()));
}

/** Prüfergebnisse einrechnen (Fehler hier dürfen die Suche nie stören). */
export async function recordShopChecks(userId: string, checks: { url: string; status: StockStatus }[]) {
  if (!checks.length) return;
  try {
    const supabase = await createClient();
    const next = addChecks(await read(), checks);
    await supabase.from("analysis_cache").upsert({ user_id: userId, feature: FEATURE, cache_key: KEY, result: next, expires_at: null }, { onConflict: "user_id,feature,cache_key" });
  } catch (err) {
    console.error("[shop-hosts]", (err as Error).message);
  }
}
