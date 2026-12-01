import type { Metadata } from "next";
import { Heart, Link2 } from "lucide-react";
import { BudgetCard } from "@/components/shopping/budget-card";
import { WishlistBoard } from "@/components/shopping/wishlist-board";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { isAiConfigured } from "@/lib/ai/client";
import { requireUser } from "@/lib/auth";
import { getBudgetSummary, listWishlist } from "@/lib/db/shopping";
import { WISHLIST_SORTS, type WishlistSort } from "@/lib/shopping/schema";

export const metadata: Metadata = { title: "Wunschliste" };

const STATUS_TABS = { open: "Offen", purchased: "Gekauft", dismissed: "Verworfen" } as const;
type StatusTab = keyof typeof STATUS_TABS;

export default async function WishlistPage({ searchParams }: PageProps<"/wishlist">) {
  await requireUser();
  const sp = await searchParams;
  const status: StatusTab = typeof sp.status === "string" && sp.status in STATUS_TABS ? (sp.status as StatusTab) : "open";
  const sort: WishlistSort = typeof sp.sort === "string" && sp.sort in WISHLIST_SORTS ? (sp.sort as WishlistSort) : "priority";
  const [{ entries, pieces }, budget] = await Promise.all([listWishlist({ status, sort }), getBudgetSummary()]);

  return (
    <>
      <PageHeader
        eyebrow="Shopping"
        title="Wunschliste"
        description="Mögliche Anschaffungen mit Priorität, Zielpreis und nachgerechneter Kompatibilität. Nach dem Kauf übernimmst du sie mit einem Klick in den Kleiderschrank."
        actions={
          <ButtonLink href="/shopping/check" size="md">
            <Link2 aria-hidden className="h-4 w-4" strokeWidth={1.5} /> Teil per Link prüfen
          </ButtonLink>
        }
      />
      <BudgetCard budget={budget} />
      <WishlistBoard
        entries={entries}
        pieces={pieces}
        status={status}
        sort={sort}
        tabs={STATUS_TABS}
        aiAvailable={isAiConfigured()}
        empty={
          <EmptyState
            icon={Heart}
            title={status === "open" ? "Noch keine Wünsche" : status === "purchased" ? "Noch nichts gekauft" : "Nichts verworfen"}
            description={
              status === "open"
                ? "Prüfe ein Teil per Link im Shopping-Assistenten und lege es auf die Wunschliste – mit Bewertung, wie gut es zu deinem Schrank passt."
                : "Hier erscheinen Einträge, sobald du sie entsprechend markierst."
            }
            action={status === "open" && <ButtonLink href="/shopping/check">Teil prüfen</ButtonLink>}
          />
        }
      />
    </>
  );
}
