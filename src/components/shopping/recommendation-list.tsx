"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Heart, Plus, Shirt } from "lucide-react";
import { dismissRecommendationAction, resetDismissedRecommendationsAction, type RecommendationInput, wishlistRecommendationAction } from "@/app/(app)/shopping/actions";
import type { AnalysisView, PieceView } from "@/lib/db/shopping";
import { COLORS } from "@/lib/wardrobe/vocabulary";
import { Button } from "@/components/ui/button";
import { ProductSearchPanel } from "./product-search-panel";

type Rec = AnalysisView["recommendations"][number];

const toInput = (r: Rec): RecommendationInput => ({
  title: r.title,
  categoryId: r.categoryId,
  subcategoryId: r.subcategoryId,
  color: r.color,
  formality: r.formality,
  rationale: r.rationale,
  additional: r.additional,
  method: r.method,
  examples: r.examples,
  priority: r.priority,
});

export function RecommendationList({
  recommendations,
  pieces,
  hasDismissed,
  aiAvailable,
}: {
  recommendations: Rec[];
  pieces: Record<string, PieceView>;
  hasDismissed: boolean;
  aiAvailable: boolean;
}) {
  const router = useRouter();
  const [done, setDone] = useState<Record<string, "wishlisted" | "dismissed">>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function act(r: Rec, kind: "wishlisted" | "dismissed") {
    setError(null);
    start(async () => {
      const res = kind === "wishlisted" ? await wishlistRecommendationAction(toInput(r)) : await dismissRecommendationAction(toInput(r));
      if (!res.ok) setError(res.error);
      else setDone((d) => ({ ...d, [r.key]: kind }));
    });
  }

  return (
    <div>
      {recommendations.length === 0 ? (
        <p className="text-sm text-muted">Keine weiteren Empfehlungen – mit deinen Teilen lässt sich bereits viel kombinieren.</p>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {recommendations.map((r) => (
            <li key={r.key} className="flex flex-col rounded-(--radius-card) border border-line bg-surface p-5">
              <div className="flex items-start gap-3">
                <span aria-hidden className="mt-1 h-4 w-4 shrink-0 rounded-full border border-line" style={{ background: r.color ? (COLORS[r.color] ?? "transparent") : "transparent" }} />
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] leading-snug text-ink">{r.title}</p>
                  <p className="mt-0.5 text-xs text-muted">Priorität {r.priority}</p>
                </div>
                {r.additional > 0 && (
                  <span className="shrink-0 text-right">
                    <span className="block font-display text-2xl leading-none text-ink tabular-nums">{r.kind === "complements" ? r.additional : `+${r.additional}`}</span>
                    <span className="text-[10px] tracking-wide text-muted uppercase">{r.kind === "complements" ? "ergänzt" : "Outfits"}</span>
                  </span>
                )}
              </div>
              <p className="mt-3 text-sm leading-relaxed text-ink-soft">{r.rationale}</p>
              {r.examples.length > 0 && (
                <div className="mt-3 space-y-1.5" aria-label="Beispiele">
                  {r.examples.slice(0, 2).map((ids) => (
                    <div key={ids.join("-")} className="flex items-center gap-1.5">
                      <span className="flex h-12 w-9 items-center justify-center rounded-sm border border-dashed border-ink text-[9px] text-muted">neu</span>
                      <Plus aria-hidden className="h-3 w-3 text-muted" />
                      {ids.map((id) => (
                        <span key={id} title={pieces[id]?.name} className="block h-12 w-9 overflow-hidden rounded-sm border border-line bg-photo">
                          {pieces[id]?.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={pieces[id].imageUrl!} alt={pieces[id].name} className="h-full w-full object-contain p-0.5" />
                          ) : (
                            <Shirt aria-hidden className="m-auto mt-3.5 h-4 w-4 text-line-strong" strokeWidth={1} />
                          )}
                        </span>
                      ))}
                    </div>
                  ))}
                </div>
              )}
              <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
                {done[r.key] === "wishlisted" ? (
                  <p className="flex items-center gap-2 text-sm text-ink">
                    <Heart aria-hidden className="h-4 w-4 fill-ink" strokeWidth={1.5} /> Auf der <Link href="/wishlist" className="underline underline-offset-4">Wunschliste</Link>
                  </p>
                ) : done[r.key] === "dismissed" ? (
                  <p className="text-sm text-muted">Ausgeblendet.</p>
                ) : (
                  <>
                    <Button size="sm" variant="secondary" onClick={() => act(r, "wishlisted")} disabled={pending}>
                      <Heart aria-hidden className="h-3.5 w-3.5" strokeWidth={1.5} /> Auf die Wunschliste
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => act(r, "dismissed")} disabled={pending}>Ausblenden</Button>
                  </>
                )}
                {done[r.key] !== "dismissed" && (
                  <ProductSearchPanel categoryId={r.categoryId} subcategoryId={r.subcategoryId} color={r.color || null} formality={r.formality} aiAvailable={aiAvailable} />
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
      <p className="mt-4 text-xs leading-relaxed text-muted">
        Empfohlen werden Arten von Teilen (Bereich, Farbe, Formalität), keine konkreten Produkte. Für ein konkretes Teil nutze oben die Kaufberatung per Link.
        {hasDismissed && (
          <>
            {" "}
            <button
              type="button"
              className="underline underline-offset-4 hover:text-ink"
              onClick={() =>
                start(async () => {
                  await resetDismissedRecommendationsAction();
                  setDone({});
                  router.refresh();
                })
              }
            >
              Ausgeblendete wieder anzeigen
            </button>
          </>
        )}
      </p>
    </div>
  );
}
