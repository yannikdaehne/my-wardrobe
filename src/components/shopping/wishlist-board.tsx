"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ChevronDown, ExternalLink, RefreshCw, ShoppingBag, Shirt } from "lucide-react";
import { deleteWishlistItemAction, reassessWishlistItemAction, updateWishlistItemAction } from "@/app/(app)/shopping/actions";
import type { PieceView, WishlistEntry } from "@/lib/db/shopping";
import { PRIORITIES, WISHLIST_SORTS, type WishlistSort } from "@/lib/shopping/schema";
import { Button, buttonClasses } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Menu } from "@/components/ui/menu";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { AssessmentPanel, ScoreBadge } from "./assessment-panel";
import { ProductSearchPanel } from "./product-search-panel";

const money = (n: number | null, currency: string) => (n == null ? null : n.toLocaleString("de-DE", { style: "currency", currency }));
const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("de-DE") : null);
const parseMoney = (v: string) => {
  const n = Number(v.replace(/\./g, "").replace(",", "."));
  return v.trim() === "" ? null : Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : undefined;
};

export function WishlistBoard({
  entries,
  pieces,
  status,
  sort,
  tabs,
  empty,
  aiAvailable,
}: {
  entries: WishlistEntry[];
  pieces: Record<string, PieceView>;
  status: WishlistEntry["status"];
  sort: WishlistSort;
  tabs: Record<WishlistEntry["status"], string>;
  empty: React.ReactNode;
  aiAvailable: boolean;
}) {
  const router = useRouter();
  const go = (next: { status?: string; sort?: string }) => {
    const sp = new URLSearchParams();
    const s = next.status ?? status;
    const o = next.sort ?? sort;
    if (s !== "open") sp.set("status", s);
    if (o !== "priority") sp.set("sort", o);
    router.push(`/wishlist${sp.size ? `?${sp}` : ""}`);
  };

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Status" className="flex gap-1">
          {(Object.keys(tabs) as WishlistEntry["status"][]).map((k) => (
            <button
              key={k}
              role="tab"
              aria-selected={k === status}
              onClick={() => go({ status: k })}
              className={cn("rounded-full px-3.5 py-1.5 text-sm transition-colors", k === status ? "bg-ink text-on-ink" : "text-muted hover:text-ink")}
            >
              {tabs[k]}
            </button>
          ))}
        </div>
        <Select aria-label="Sortierung" className="w-56" value={sort} onChange={(e) => go({ sort: e.target.value })}>
          {Object.entries(WISHLIST_SORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
      </div>
      {entries.length === 0 ? empty : (
        <ul className="space-y-4">
          {entries.map((e) => (
            <li key={e.id}>
              <WishlistCard entry={e} pieces={pieces} aiAvailable={aiAvailable} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function WishlistCard({ entry: e, pieces, aiAvailable }: { entry: WishlistEntry; pieces: Record<string, PieceView>; aiAvailable: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState(e.targetPrice != null ? String(e.targetPrice).replace(".", ",") : "");
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function run(task: () => Promise<{ ok: boolean; error?: string }>) {
    setError(null);
    start(async () => {
      const r = await task();
      if (!r.ok) setError(r.error ?? "Aktion fehlgeschlagen.");
      router.refresh();
    });
  }

  const reached = e.price != null && e.targetPrice != null && e.price <= e.targetPrice;

  return (
    <article className={cn("overflow-hidden rounded-(--radius-card) border border-line bg-surface", pending && "opacity-70")}>
      <div className="grid grid-cols-[5.5rem_1fr] gap-4 p-4 sm:grid-cols-[6.5rem_1fr_auto] sm:gap-6 sm:p-5">
        <div className="aspect-[4/5] overflow-hidden rounded-sm border border-line bg-photo">
          {e.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={e.imageUrl} alt={e.name} loading="lazy" className="h-full w-full object-contain p-1" />
          ) : (
            <div className="flex h-full items-center justify-center"><Shirt aria-hidden className="h-6 w-6 text-line-strong" strokeWidth={1} /></div>
          )}
        </div>

        <div className="min-w-0 space-y-1.5">
          {e.brand && <p className="eyebrow">{e.brand}</p>}
          <p className="text-[15px] leading-snug text-ink">{e.name}</p>
          <p className="text-xs text-muted">{[e.categoryLabel, e.color, e.size ? `Größe ${e.size}` : null, e.retailer].filter(Boolean).join(" · ")}</p>
          <p className="text-sm text-ink-soft">
            {money(e.price, e.currency) ?? "Preis unbekannt"}
            {e.price != null && e.priceCheckedAt && <span className="text-xs text-muted"> (Stand {date(e.priceCheckedAt)})</span>}
            {reached && <span className="ml-2 rounded-full bg-sand/25 px-2 py-0.5 text-xs text-ink">Zielpreis erreicht</span>}
          </p>
          {e.status === "open" && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Select
                aria-label="Priorität"
                className="h-8 w-44 py-0 text-xs"
                value={e.priority}
                onChange={(ev) => run(() => updateWishlistItemAction(e.id, { priority: Number(ev.target.value) }))}
              >
                {Object.entries(PRIORITIES).map(([k, v]) => <option key={k} value={k}>Priorität: {v}</option>)}
              </Select>
              <form
                className="flex items-center gap-1"
                onSubmit={(ev) => {
                  ev.preventDefault();
                  const v = parseMoney(target);
                  if (v === undefined) setError("Bitte einen gültigen Zielpreis angeben.");
                  else run(() => updateWishlistItemAction(e.id, { targetPrice: v }));
                }}
              >
                <Input aria-label="Zielpreis" inputMode="decimal" className="h-8 w-28 text-xs" placeholder="Zielpreis" value={target} onChange={(ev) => setTarget(ev.target.value)} />
                {target !== (e.targetPrice != null ? String(e.targetPrice).replace(".", ",") : "") && (
                  <Button size="sm" variant="ghost" type="submit">Speichern</Button>
                )}
              </form>
            </div>
          )}
          {error && <p role="alert" className="text-xs text-danger">{error}</p>}
        </div>

        <div className="col-span-2 flex flex-wrap items-center gap-2 sm:col-span-1 sm:flex-col sm:items-end sm:justify-between">
          <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex items-center gap-2 rounded-full text-left">
            <ScoreBadge score={e.score} size="sm" />
            <span className="text-xs text-muted">{e.combinations != null ? `${e.combinations} Outfit${e.combinations === 1 ? "" : "s"}` : "Details"}</span>
            <ChevronDown aria-hidden className={cn("h-4 w-4 text-muted transition-transform", open && "rotate-180")} />
          </button>
          <div className="flex items-center gap-1">
            {e.status === "open" && (
              <Link href={`/wardrobe/new?wishlist=${e.id}`} className={buttonClasses("secondary", "sm")}>
                <ShoppingBag aria-hidden className="h-3.5 w-3.5" strokeWidth={1.5} /> Gekauft
              </Link>
            )}
            {e.status === "purchased" && e.purchasedItemId && (
              <Link href={`/wardrobe/${e.purchasedItemId}`} className={buttonClasses("secondary", "sm")}>Im Kleiderschrank</Link>
            )}
            {e.productUrl && (
              <a href={e.productUrl} target="_blank" rel="noopener noreferrer" aria-label="Im Shop öffnen" className="flex h-9 w-9 items-center justify-center rounded-full text-muted hover:text-ink">
                <ExternalLink aria-hidden className="h-4 w-4" strokeWidth={1.5} />
              </a>
            )}
            <Menu
              label={`Aktionen für ${e.name}`}
              trigger={<span className="flex h-9 w-9 items-center justify-center rounded-full text-muted hover:text-ink">…</span>}
              items={[
                ...(e.status !== "purchased" ? [{ label: "Bewertung aktualisieren", onSelect: () => run(() => reassessWishlistItemAction(e.id)) }] : []),
                ...(e.status === "open"
                  ? [{ label: "Verwerfen", onSelect: () => run(() => updateWishlistItemAction(e.id, { status: "dismissed" })) }]
                  : e.status === "dismissed"
                    ? [{ label: "Wieder auf die Wunschliste", onSelect: () => run(() => updateWishlistItemAction(e.id, { status: "open" })) }]
                    : []),
                { label: "Löschen …", danger: true, onSelect: () => setConfirm(true) },
              ]}
            />
          </div>
        </div>
      </div>

      {e.status === "open" && !e.productUrl && e.candidate && aiAvailable && (
        <div className="border-t border-line px-4 py-3 sm:px-5">
          <p className="mb-2 text-xs text-muted">Allgemeiner Wunsch ohne konkretes Produkt.</p>
          <ProductSearchPanel categoryId={e.candidate.categoryId} subcategoryId={e.candidate.subcategoryId} color={e.candidate.color} formality={e.candidate.formality} aiAvailable={aiAvailable} />
        </div>
      )}

      {open && (
        <div className="border-t border-line px-4 py-5 sm:px-5">
          <AssessmentPanel
            data={{ score: e.score, combinations: e.combinations, method: e.method, parts: e.parts, reasons: e.reasons, unknown: e.unknown, examples: e.examples, similarIds: e.similarIds }}
            pieces={pieces}
            newImageUrl={e.imageUrl}
          />
          <p className="mt-4 flex items-center gap-2 text-xs text-muted">
            <RefreshCw aria-hidden className="h-3 w-3" />
            Berechnet am {date(e.computedAt) ?? "–"} mit deinem damaligen Kleiderschrank. Über „…“ → „Bewertung aktualisieren“ neu berechnen.
          </p>
          {e.notes && <p className="mt-3 text-sm text-ink-soft">{e.notes}</p>}
        </div>
      )}

      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        pending={pending}
        title="Eintrag löschen?"
        description="Der Eintrag und sein Bild werden endgültig von der Wunschliste entfernt. Teile im Kleiderschrank bleiben unberührt."
        confirmLabel="Endgültig löschen"
        onConfirm={() =>
          run(async () => {
            const r = await deleteWishlistItemAction(e.id);
            if (r.ok) setConfirm(false);
            return r;
          })
        }
      />
    </article>
  );
}
