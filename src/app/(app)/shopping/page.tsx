import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChartColumn, ChevronRight, LayoutGrid, type LucideIcon, Scale, Search, Sparkles } from "lucide-react";
import { WishlistBadge } from "@/components/shopping/tool-page";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth";
import { getWardrobeAnalysis } from "@/lib/db/shopping";
import { getShoppingView } from "@/lib/db/shopping-view";

export const metadata: Metadata = { title: "Shopping-Assistent" };

type Tile = { href: string; icon: LucideIcon; title: string; text: string; status?: React.ReactNode };

function ToolTile({ t }: { t: Tile }) {
  const Icon = t.icon;
  return (
    <Link
      href={t.href}
      className="group flex h-full gap-4 rounded-(--radius-card) border border-line bg-surface p-5 transition-colors hover:border-line-strong md:p-6"
    >
      <Icon aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-taupe" strokeWidth={1.5} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-display text-xl text-ink">{t.title}</span>
        <span className="mt-1 text-sm leading-relaxed text-muted">{t.text}</span>
        {t.status && <span className="mt-auto pt-3 text-xs text-ink-soft">{t.status}</span>}
      </span>
      <ChevronRight aria-hidden className="mt-1 h-4 w-4 shrink-0 text-line-strong transition-colors group-hover:text-ink" strokeWidth={1.5} />
    </Link>
  );
}

function Group({ title, tiles }: { title: string; tiles: Tile[] }) {
  return (
    <section aria-label={title}>
      <p className="eyebrow mb-3">{title}</p>
      <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
        {tiles.map((t) => (
          <li key={t.href}>
            <ToolTile t={t} />
          </li>
        ))}
      </ul>
    </section>
  );
}

export default async function ShoppingPage({ searchParams }: PageProps<"/shopping">) {
  await requireUser();
  // Alte Links (vor der Aufteilung in eigene Seiten) weiterleiten
  const sp = await searchParams;
  if (typeof sp.anchor === "string") redirect(`/shopping/outfit?anchor=${encodeURIComponent(sp.anchor)}`);
  if (typeof sp.check === "string") redirect(`/shopping/check?check=${encodeURIComponent(sp.check)}`);

  const [view, analysis] = await Promise.all([getShoppingView(), getWardrobeAnalysis()]);
  const cap = view.capsule.bySeason[view.capsule.current];
  const capTotal = cap ? cap.pieces.length + cap.gaps.length : 0;
  const a = analysis.analysis;

  const buy: Tile[] = [
    { href: "/shopping/outfit", icon: Sparkles, title: "Outfit zusammenstellen", text: "Zu eigenen Teilen oder ganz neu – am Model gezeigt, mit Links zum Kaufen." },
    { href: "/shopping/piece", icon: Search, title: "Passendes Teil finden", text: "Ein bestimmtes Teil suchen – nur geprüfte Produkte, lieferbar in deiner Größe." },
    { href: "/shopping/check", icon: Scale, title: "Lohnt sich dieser Kauf?", text: "Produktlink einfügen: Kaufen, Überlegen oder Eher nicht." },
  ];
  const plan: Tile[] = [
    {
      href: "/shopping/capsule",
      icon: LayoutGrid,
      title: "Capsule Wardrobe",
      text: "Stimmige Auswahl aus deinem Schrank je Saison – und was noch fehlt.",
      status: cap ? (
        <span className="flex items-center gap-3">
          <span className="h-1 w-16 shrink-0 overflow-hidden rounded-full bg-line" aria-hidden>
            <span className="block h-full rounded-full bg-ink" style={{ width: `${capTotal ? Math.round((cap.pieces.length / capTotal) * 100) : 0}%` }} />
          </span>
          {cap.seasonLabel} · {cap.gaps.length} {cap.gaps.length === 1 ? "Teil fehlt" : "Teile fehlen"}
        </span>
      ) : (
        "Noch nicht erstellt"
      ),
    },
    {
      href: "/shopping/analysis",
      icon: ChartColumn,
      title: "Schrank-Check",
      text: "Wie viele Outfits dein Schrank ergibt, wo es Lücken und Dopplungen gibt.",
      status: `${a.outfitCount.toLocaleString("de-DE")}${a.outfitCountCapped ? "+" : ""} Outfits möglich · ${analysis.gaps.length} Hinweis${analysis.gaps.length === 1 ? "" : "e"}`,
    },
  ];

  return (
    <>
      <PageHeader
        eyebrow="Shopping"
        title="Shopping-Assistent"
        description="Gezielt ergänzen statt spontan kaufen – passend zu deinem Schrank und Stilprofil."
        className="mb-8 md:mb-10"
        actions={<WishlistBadge open={view.wishlistOpen} budgetLeft={view.budgetLeft} />}
      />
      <div className="space-y-8">
        <Group title="Kaufen" tiles={buy} />
        <Group title="Planen" tiles={plan} />
      </div>
    </>
  );
}
