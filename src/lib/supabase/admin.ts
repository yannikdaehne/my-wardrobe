import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getPublicEnv } from "@/lib/env";
import { getServerEnv } from "@/lib/env.server";

/**
 * Administrativer Client mit Secret Key – umgeht RLS!
 * Nur für eng begrenzte serverseitige Aufgaben verwenden (Account-Löschung,
 * Protokollierung der KI-Nutzung). Niemals Nutzereingaben ungeprüft übergeben
 * und immer explizit nach user_id filtern.
 */
export function createAdminClient() {
  const { SUPABASE_SECRET_KEY } = getServerEnv();
  if (!SUPABASE_SECRET_KEY) {
    throw new Error("SUPABASE_SECRET_KEY ist nicht gesetzt.");
  }
  return createClient(getPublicEnv().NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
