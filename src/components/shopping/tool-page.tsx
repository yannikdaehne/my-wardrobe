import Link from "next/link";
import { ArrowLeft, Heart } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";

const eur = (n: number) => n.toLocaleString("de-DE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });

/** Merkliste und freies Budget – oben rechts auf allen Seiten des Shopping-Assistenten. */
export function WishlistBadge({ open, budgetLeft }: { open: number; budgetLeft: number | null }) {
  return (
    <Link href="/wishlist" className="flex items-center gap-4 rounded-(--radius-card) border border-line bg-surface px-4 py-2 text-sm text-ink-soft hover:border-line-strong hover:text-ink">
      <span className="flex items-center gap-1.5"><Heart aria-hidden className="h-4 w-4" strokeWidth={1.5} /> Merkliste {open}</span>
      {budgetLeft != null && <span className="tabular-nums">{budgetLeft >= 0 ? `${eur(budgetLeft)} frei` : `${eur(-budgetLeft)} über Budget`}</span>}
    </Link>
  );
}

/** Rahmen einer Werkzeug-Seite: zurück zur Übersicht, Titel, kurze Beschreibung. */
export function ToolPage({ title, description, actions, children }: { title: string; description: string; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <>
      <Link href="/shopping" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft aria-hidden className="h-4 w-4" strokeWidth={1.5} /> Shopping-Assistent
      </Link>
      <PageHeader eyebrow="Shopping" title={title} description={description} actions={actions} className="mb-6 md:mb-8" />
      {children}
    </>
  );
}
