import type { Metadata } from "next";
import { LearnedPreferences, type LearnedRow } from "@/components/style/learned-preferences";
import { StyleProfileForm, type StyleProfileValues } from "@/components/style/style-profile-form";
import { PageHeader } from "@/components/ui/page-header";
import { isAiConfigured } from "@/lib/ai/client";
import { requireUser } from "@/lib/auth";
import { getFacets } from "@/lib/db/wardrobe";
import { toPersonalProfile } from "@/lib/style/personal";
import { createClient } from "@/lib/supabase/server";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = { title: "Stilprofil" };

export default async function StyleProfilePage() {
  await requireUser();
  const supabase = await createClient();
  const [{ data: profile }, { data: learned }, { count: unprocessed }, facets] = await Promise.all([
    supabase.from("style_preferences").select("*").maybeSingle(),
    supabase
      .from("learned_preferences")
      .select("id, kind, statement, weight, confidence, evidence_count, source, is_active, user_edited")
      .order("is_active", { ascending: false })
      .order("confidence", { ascending: false })
      .order("updated_at", { ascending: false }),
    supabase.from("outfit_feedback").select("id", { count: "exact", head: true }).is("processed_at", null),
    getFacets(),
  ]);
  const p = (profile ?? {}) as Record<string, unknown>;
  const arr = (k: string) => (Array.isArray(p[k]) ? (p[k] as string[]) : []);
  const personal = toPersonalProfile(p);
  const initial: StyleProfileValues = {
    ...personal,
    style_weights: (p.style_weights as StyleProfileValues["style_weights"]) ?? {},
    preferred_colors: arr("preferred_colors"),
    disliked_colors: arr("disliked_colors"),
    preferred_fits: arr("preferred_fits"),
    preferred_materials: arr("preferred_materials"),
    preferred_brands: arr("preferred_brands"),
    preferred_shops: arr("preferred_shops"),
    work_occasions: arr("work_occasions"),
    private_occasions: arr("private_occasions"),
    general_notes: (p.general_notes as string | null) ?? null,
    height_cm: (p.height_cm as number | null) ?? null,
    sizes: (p.sizes as StyleProfileValues["sizes"]) ?? {},
    fit_notes: (p.fit_notes as string | null) ?? null,
  };
  return (
    <>
      <PageHeader
        eyebrow="Persönlich"
        title="Stilprofil"
        description="Wer du bist, was du magst und was du brauchst – Grundlage für Outfit-Vorschläge, Kaufideen, Produktsuche und Outfit-Bilder."
        actions={<ButtonLink href="/welcome?again=1" variant="secondary" size="sm">Fragenkatalog erneut durchgehen</ButtonLink>}
      />
      <div className="grid gap-16 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <StyleProfileForm initial={initial} brandSuggestions={(facets.brands ?? []).map((b) => b.value)} />
        <div>
          <LearnedPreferences
            rows={(learned ?? []).map((l) => ({ ...l, weight: Number(l.weight), confidence: Number(l.confidence) })) as LearnedRow[]}
            unprocessed={unprocessed ?? 0}
            aiAvailable={isAiConfigured()}
          />
        </div>
      </div>
    </>
  );
}
