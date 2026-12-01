import type { Metadata } from "next";
import { Onboarding, type OnboardingValues } from "@/components/onboarding/onboarding";
import { requireUser } from "@/lib/auth";
import { toPersonalProfile } from "@/lib/style/personal";
import { createClient } from "@/lib/supabase/server";
import { t } from "@/lib/i18n";
import type { StyleKey } from "@/lib/wardrobe/vocabulary";

export const metadata: Metadata = { title: "Willkommen" };

/** Fragenkatalog nach der Registrierung – auch später über das Stilprofil erneut aufrufbar. */
export default async function WelcomePage({ searchParams }: PageProps<"/welcome">) {
  await requireUser();
  const sp = await searchParams;
  const supabase = await createClient();
  const [{ data: style }, { data: profile }] = await Promise.all([
    supabase.from("style_preferences").select("*").maybeSingle(),
    supabase.from("user_profiles").select("display_name").maybeSingle(),
  ]);
  const row = (style ?? {}) as Record<string, unknown>;
  const p = toPersonalProfile(row);
  const arr = (k: string) => (Array.isArray(row[k]) ? (row[k] as string[]) : []);
  const initial: OnboardingValues = {
    ...p,
    style_weights: (row.style_weights as Partial<Record<StyleKey, 0.5 | 1>>) ?? {},
    preferred_colors: arr("preferred_colors"),
    disliked_colors: arr("disliked_colors"),
  };
  const name = typeof profile?.display_name === "string" && profile.display_name.trim() ? profile.display_name.trim().split(/\s+/)[0] : null;

  return (
    <main className="min-h-dvh bg-canvas pt-safe">
      <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col px-page pt-8 md:pt-14">
        <p className="font-display text-xl font-medium tracking-tight text-ink">{t.app.name}</p>
        <Onboarding initial={initial} name={name} repeat={sp.again === "1"} />
      </div>
    </main>
  );
}
