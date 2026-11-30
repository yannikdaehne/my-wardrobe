import type { Metadata } from "next";
import { Heart } from "lucide-react";
import { PurchaseAdvisor } from "@/components/shopping/purchase-advisor";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { isAiConfigured } from "@/lib/ai/client";
import { requireUser } from "@/lib/auth";
import { getCategoryTree } from "@/lib/db/categories";
import { getWardrobeAnalysis } from "@/lib/db/shopping";
import { WardrobeAnalysis } from "@/components/shopping/wardrobe-analysis";

export const metadata: Metadata = { title: "Shopping-Assistent" };

export default async function ShoppingPage() {
  await requireUser();
  const [categories, analysis] = await Promise.all([getCategoryTree(), getWardrobeAnalysis()]);
  return (
    <>
      <PageHeader
        eyebrow="Shopping"
        title="Shopping-Assistent"
        description="Gezielte Ergänzungen mit echtem Mehrwert statt möglichst vieler Produkte. Jede Bewertung ist nachgerechnet, nicht geschätzt."
        actions={
          <ButtonLink href="/wishlist" variant="secondary" size="md">
            <Heart aria-hidden className="h-4 w-4" strokeWidth={1.5} /> Wunschliste
          </ButtonLink>
        }
      />
      <PurchaseAdvisor categories={categories} aiAvailable={isAiConfigured()} />

      <section aria-labelledby="analysis-title" className="mt-14">
        <div className="mb-6 flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="analysis-title" className="font-display text-3xl text-ink">Kleiderschrank-Analyse</h2>
          <p className="text-xs text-muted">Aus deinen Teilen berechnet – ohne KI, ohne Kosten.</p>
        </div>
        <WardrobeAnalysis view={analysis} hasDismissed={analysis.dismissedCount > 0} aiAvailable={isAiConfigured()} />
      </section>

    </>
  );
}
