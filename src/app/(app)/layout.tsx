import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/**
 * Laufzeitgrenze für Seiten und ihre Server Actions (Vercel). KI-Aktionen dauern teils lange:
 * Outfit zusammenstellen ca. 60–90 s, Model-Bild ca. 30 s, Bilder vereinheitlichen ca. 1 min.
 * 300 s ist das Maximum im Hobby-Tarif (Fluid Compute).
 */
export const maxDuration = 300;

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  // Einmalig nach der Registrierung: kurzer Fragenkatalog (überspringbar)
  const supabase = await createClient();
  const { data: settings } = await supabase.from("user_settings").select("onboarding_completed_at").maybeSingle();
  if (settings && !settings.onboarding_completed_at) redirect("/welcome");
  return <AppShell email={user.email}>{children}</AppShell>;
}
