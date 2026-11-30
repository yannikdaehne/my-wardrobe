import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export const WARDROBE_BUCKET = "wardrobe";
const SIGNED_URL_TTL_SECONDS = 60 * 60;

/**
 * Erzeugt zeitlich begrenzte, signierte URLs für private Bilder (ein Request
 * für beliebig viele Pfade). Bilder sind niemals öffentlich abrufbar.
 */
export async function signImagePaths(supabase: SupabaseClient, paths: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(paths.filter(Boolean))];
  const map = new Map<string, string>();
  if (unique.length === 0) return map;
  const { data } = await supabase.storage.from(WARDROBE_BUCKET).createSignedUrls(unique, SIGNED_URL_TTL_SECONDS);
  for (const entry of data ?? []) {
    if (entry.path && entry.signedUrl) map.set(entry.path, entry.signedUrl);
  }
  return map;
}
