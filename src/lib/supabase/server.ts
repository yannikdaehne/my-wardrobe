import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { getPublicEnv } from "@/lib/env";

/**
 * Supabase-Client für Server Components, Server Actions und Route Handler.
 * Läuft mit den Rechten des angemeldeten Nutzers – RLS greift.
 * Pro Anfrage neu erzeugen, nie global teilen.
 */
export async function createClient() {
  // Zuerst Cookies lesen: markiert die Route als dynamisch (pro Anfrage gerendert).
  const cookieStore = await cookies();
  const env = getPublicEnv();

  return createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // In Server Components können keine Cookies gesetzt werden. Der Proxy
          // (src/proxy.ts) aktualisiert die Sitzung bei jeder Anfrage.
        }
      },
    },
  });
}
