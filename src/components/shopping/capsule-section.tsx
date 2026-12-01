"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Heart, Sparkles } from "lucide-react";
import { resetCapsuleTuningAction, tuneCapsuleAction, wishlistRecommendationAction } from "@/app/(app)/shopping/actions";
import type { CapsuleEntryView, ShoppingPiece, ShoppingView } from "@/lib/db/shopping-view";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { PieceThumb } from "./piece-thumb";
import { ProductSearchPanel } from "./product-search-panel";

const ideaTitle = (e: CapsuleEntryView) => (e.color && !e.label.toLowerCase().includes(e.color.toLowerCase()) ? `${e.label} in ${e.color}` : e.label);

function EntryRow({ e, pieces, aiAvailable, wishlisted, onWish }: { e: CapsuleEntryView; pieces: Map<string, ShoppingPiece>; aiAvailable: boolean; wishlisted: boolean; onWish: (e: CapsuleEntryView) => void }) {
  const facts = [
    e.because,
    e.missing > 0 && e.quantity > 1 ? `${e.haveIds.length} von ${e.quantity} vorhanden` : null,
    e.outfits > 0 ? `+${e.outfits} Outfit${e.outfits === 1 ? "" : "s"}` : null,
  ].filter(Boolean);
  return (
    <li className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start">
      <div className="min-w-0 flex-1">
        <p className="text-[15px] text-ink">{ideaTitle(e)}</p>
        <p className="mt-0.5 text-xs text-muted">{facts.join(" · ")}</p>
        {e.haveIds.length > 0 && (
          <div className="mt-2 flex gap-1.5" aria-label="Schon vorhanden">
            {e.haveIds.map((id) => <PieceThumb key={id} piece={pieces.get(id)} size="sm" />)}
          </div>
        )}
      </div>
      {e.missing > 0 && (
        <div className="flex flex-wrap items-start gap-2 sm:max-w-[60%] sm:justify-end">
          {wishlisted ? (
            <span className="flex h-8 items-center gap-1.5 text-xs text-muted"><Heart aria-hidden className="h-3.5 w-3.5 fill-current" /> Gemerkt</span>
          ) : (
            <Button size="sm" variant="ghost" onClick={() => onWish(e)}><Heart aria-hidden className="h-3.5 w-3.5" strokeWidth={1.5} /> Merken</Button>
          )}
          <ProductSearchPanel categoryId={e.categoryId} subcategoryId={e.subcategoryId} color={e.color} formality={e.formality} details={e.label} aiAvailable={aiAvailable} />
        </div>
      )}
    </li>
  );
}

/** „Was dir fehlt“: Abgleich mit einer Grundgarderobe aus dem Stilprofil, nach Jahreszeit gefiltert. */
export function CapsuleSection({ view, embedded = false }: { view: ShoppingView; /** Ohne eigenen Rahmen und Titel (in einem einklappbaren Bereich) */ embedded?: boolean }) {
  const router = useRouter();
  const c = view.capsule;
  const pieces = new Map(view.pieces.map((p) => [p.id, p]));
  const [showMore, setShowMore] = useState(false);
  const [open, setOpen] = useState<null | "present" | "later">(null);
  const [wished, setWished] = useState<Set<string>>(new Set(view.wishlisted));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const top = c.now.slice(0, 4);
  const more = c.now.slice(4);
  const share = c.totalUnits ? Math.round((c.haveUnits / c.totalUnits) * 100) : 0;

  function wish(e: CapsuleEntryView) {
    const title = ideaTitle(e);
    setMsg(null);
    start(async () => {
      const r = await wishlistRecommendationAction({
        title, categoryId: e.categoryId, subcategoryId: e.subcategoryId, color: e.color ?? "", formality: e.formality,
        rationale: `Grundgarderobe: ${e.because}`, additional: e.outfits, method: "", examples: [], priority: 3,
      });
      if (r.ok) setWished((w) => new Set(w).add(title));
      else setMsg({ ok: false, text: r.error });
    });
  }

  function tune() {
    setMsg(null);
    start(async () => {
      const r = await tuneCapsuleAction();
      setMsg(r.ok ? { ok: true, text: r.data.changes ? `An dein Profil angepasst (${r.data.changes} Änderung${r.data.changes === 1 ? "" : "en"}).` : "Die KI sieht keinen Anpassungsbedarf – die Liste passt zu deinem Profil." } : { ok: false, text: r.error });
      router.refresh();
    });
  }

  const row = (e: CapsuleEntryView) => <EntryRow key={e.key} e={e} pieces={pieces} aiAvailable={view.aiAvailable} wishlisted={wished.has(ideaTitle(e))} onWish={wish} />;

  return (
    <section aria-labelledby={embedded ? undefined : "capsule-title"} className={embedded ? "" : "rounded-(--radius-card) border border-line bg-surface p-6 md:p-8"}>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        {!embedded && <h2 id="capsule-title" className="font-display text-2xl text-ink">Was dir fehlt</h2>}
        <p className="text-xs text-muted">Grundgarderobe für: {c.basis} · <Link href="/style-profile" className="underline underline-offset-4 hover:text-ink">Profil ändern</Link></p>
      </div>
      <div className={cn("flex items-center gap-4", embedded ? "mt-3" : "mt-5")}>
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-line" role="progressbar" aria-label="Grundgarderobe vorhanden" aria-valuemin={0} aria-valuemax={c.totalUnits} aria-valuenow={c.haveUnits}>
          <div className="h-full rounded-full bg-ink" style={{ width: `${share}%` }} />
        </div>
        <span className="text-sm text-ink tabular-nums">{c.haveUnits} von {c.totalUnits} Grundteilen</span>
      </div>
      <p className="mt-1.5 text-xs text-muted">
        Bewertet für {c.seasonText}.
        {c.tuning.state === "applied" && " An dein Profil angepasst (KI)."}
      </p>

      {top.length === 0 ? (
        <p className="mt-6 text-sm text-muted">Für {c.seasonText} fehlt nichts Wesentliches – deine Grundgarderobe ist vollständig.</p>
      ) : (
        <ul className="mt-4 divide-y divide-line border-t border-line">
          {top.map(row)}
          {showMore && more.map(row)}
        </ul>
      )}

      <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 border-t border-line pt-4 text-sm text-ink-soft">
        {more.length > 0 && (
          <button type="button" className="hover:text-ink" aria-expanded={showMore} onClick={() => setShowMore((v) => !v)}>
            {showMore ? "Weniger anzeigen" : `${more.length} weitere fehlende Teile`}
          </button>
        )}
        <button type="button" className="hover:text-ink" aria-expanded={open === "present"} onClick={() => setOpen(open === "present" ? null : "present")}>
          {c.present.length} vorhanden
        </button>
        {c.later.length > 0 && (
          <button type="button" className="hover:text-ink" aria-expanded={open === "later"} onClick={() => setOpen(open === "later" ? null : "later")}>
            Für später: {c.later.length}
          </button>
        )}
      </div>
      {open === "present" && <ul className={cn("mt-2 divide-y divide-line")}>{c.present.map(row)}</ul>}
      {open === "later" && (
        <div className="mt-2">
          <p className="text-xs text-muted">Teile für spätere Jahreszeiten – zum Beispiel für den Schlussverkauf.</p>
          <ul className="divide-y divide-line">{c.later.map(row)}</ul>
        </div>
      )}

      {view.aiAvailable && (
        <div className="mt-6 flex flex-wrap items-center gap-3 rounded-sm bg-sunken/60 px-4 py-3 text-xs text-ink-soft">
          <Sparkles aria-hidden className="h-4 w-4 shrink-0 text-taupe" strokeWidth={1.5} />
          <span className="min-w-0 flex-1">
            {c.tuning.state === "applied"
              ? `Mit KI an dein Profil angepasst${c.tuning.note ? `: ${c.tuning.note}` : "."}`
              : c.tuning.state === "stale"
                ? "Dein Profil hat sich geändert – die KI-Anpassung ist veraltet."
                : "Die Liste folgt festen Regeln. Die KI kann sie an Beruf, Hobbys und Notizen anpassen (ca. 0,01 USD, einmalig)."}
          </span>
          <Button size="sm" variant="secondary" onClick={tune} disabled={pending}>
            {pending ? "Passt an …" : c.tuning.state === "none" ? "Mit KI anpassen" : "Neu anpassen"}
          </Button>
          {c.tuning.state !== "none" && (
            <button type="button" className="underline underline-offset-4 hover:text-ink" disabled={pending} onClick={() => start(async () => { await resetCapsuleTuningAction(); router.refresh(); })}>
              Nur feste Regeln
            </button>
          )}
        </div>
      )}
      {msg && <p role={msg.ok ? "status" : "alert"} className={cn("mt-3 text-sm", msg.ok ? "text-ink-soft" : "text-danger")}>{msg.text}</p>}
    </section>
  );
}
