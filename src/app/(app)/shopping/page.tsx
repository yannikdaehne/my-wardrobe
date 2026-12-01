import type { Metadata } from "next";
import Link from "next/link";
import { Heart } from "lucide-react";
import { CapsuleWardrobe } from "@/components/shopping/capsule-wardrobe";
import { OutfitShop } from "@/components/shopping/outfit-shop";
import { PieceFinder } from "@/components/shopping/piece-finder";
import { PurchaseAdvisor } from "@/components/shopping/purchase-advisor";
import { WardrobeAnalysis } from "@/components/shopping/wardrobe-analysis";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth";
import { getCategoryTree } from "@/lib/db/categories";
import { getWardrobeAnalysis } from "@/lib/db/shopping";
import { getShoppingView } from "@/lib/db/shopping-view";
import { getDefaultModelType } from "@/lib/db/style";

export const metadata: Metadata = { title: "Shopping-Assistent" };

const eur = (n: number) => n.toLocaleString("de-DE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });

/** Einklappbarer Bereich mit Titel und einer Zeile Zusammenfassung – hält die Seite kompakt. */
function Fold({ title, summary, open, children }: { title: string; summary: string; open?: boolean; children: React.ReactNode }) {
  return (
    <details open={open} className="group rounded-(--radius-card) border border-line bg-surface">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-3.5 md:px-6">
        <span className="min-w-0">
          <span className="font-display text-lg text-ink">{title}</span>
          <span className="mt-0.5 block text-xs text-muted sm:ml-3 sm:mt-0 sm:inline">{summary}</span>
        </span>
        <span className="shrink-0 text-xs text-muted group-open:hidden">aufklappen</span>
        <span className="hidden shrink-0 text-xs text-muted group-open:inline">zuklappen</span>
      </summary>
      <div className="border-t border-line px-5 py-5 md:px-6">{children}</div>
    </details>
  );
}

export default async function ShoppingPage({ searchParams }: PageProps<"/shopping">) {
  await requireUser();
  const sp = await searchParams;
  const [categories, view, analysis, defaultModel] = await Promise.all([getCategoryTree(), getShoppingView(), getWardrobeAnalysis(), getDefaultModelType()]);
  const anchor = typeof sp.anchor === "string" ? sp.anchor : null;
  const cap = view.capsule.bySeason[view.capsule.current];
  const capsuleSummary = cap
    ? `${cap.seasonLabel}: ${cap.pieces.length} Teile vorhanden · ${cap.gaps.length} fehlen`
    : "Aus deinem Schrank und Stilprofil – mit den Teilen, die noch fehlen";

  return (
    <>
      <PageHeader
        eyebrow="Shopping"
        title="Shopping-Assistent"
        className="mb-6 md:mb-8"
        actions={
          <Link href="/wishlist" className="flex items-center gap-4 rounded-(--radius-card) border border-line bg-surface px-4 py-2 text-sm text-ink-soft hover:border-line-strong hover:text-ink">
            <span className="flex items-center gap-1.5"><Heart aria-hidden className="h-4 w-4" strokeWidth={1.5} /> Merkliste {view.wishlistOpen}</span>
            {view.budgetLeft != null && <span className="tabular-nums">{view.budgetLeft >= 0 ? `${eur(view.budgetLeft)} frei` : `${eur(-view.budgetLeft)} über Budget`}</span>}
          </Link>
        }
      />

      <div className="space-y-3">
        <OutfitShop view={view} initialAnchor={anchor} defaultModel={defaultModel} />
        <PieceFinder view={view} />

        <Fold title="Capsule Wardrobe" summary={capsuleSummary}>
          <CapsuleWardrobe view={view} />
        </Fold>
        <Fold title="Lohnt sich dieser Kauf?" summary="Produktlink prüfen: Kaufen, Überlegen oder Eher nicht" open={typeof sp.check === "string"}>
          <PurchaseAdvisor categories={categories} aiAvailable={view.aiAvailable} budgetLeft={view.budgetLeft} embedded />
        </Fold>
        <Fold
          title="Schrank-Check"
          summary={`${analysis.analysis.outfitCount.toLocaleString("de-DE")}${analysis.analysis.outfitCountCapped ? "+" : ""} Outfits möglich · ${analysis.gaps.length} Hinweis${analysis.gaps.length === 1 ? "" : "e"}`}
        >
          <WardrobeAnalysis view={analysis} />
        </Fold>
      </div>
    </>
  );
}
