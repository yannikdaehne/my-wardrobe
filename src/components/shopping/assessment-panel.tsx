import Link from "next/link";
import { Plus, Shirt } from "lucide-react";
import type { PieceView } from "@/lib/db/shopping";
import { scoreLabel } from "@/lib/shopping/compatibility";
import { cn } from "@/lib/utils";

export type AssessmentData = {
  score: number | null;
  combinations: number | null;
  method: string | null;
  parts: { label: string; points: number; max: number }[];
  reasons: string[];
  unknown: string[];
  examples: string[][];
  similarIds: string[];
};

/** Punktzahl als ruhiger Kreis mit Einordnung. */
export function ScoreBadge({ score, size = "md" }: { score: number | null; size?: "sm" | "md" }) {
  return (
    <div className={cn("flex items-center gap-3", size === "sm" && "gap-2")}>
      <span
        className={cn(
          "flex shrink-0 items-center justify-center rounded-full border font-display text-ink tabular-nums",
          size === "md" ? "h-14 w-14 border-ink text-2xl" : "h-9 w-9 border-line-strong text-sm",
        )}
        aria-label={score == null ? "Nicht bewertbar" : `Kompatibilität ${score} von 100`}
      >
        {score ?? "–"}
      </span>
      {size === "md" && (
        <div>
          <p className="text-sm text-ink">{scoreLabel(score)}</p>
          <p className="text-xs text-muted">Kompatibilität mit deinem Kleiderschrank (0–100)</p>
        </div>
      )}
    </div>
  );
}

function Thumb({ piece }: { piece?: PieceView }) {
  return (
    <div className="h-16 w-12 shrink-0 overflow-hidden rounded-sm border border-line bg-photo" title={piece ? `${piece.brand ? `${piece.brand} · ` : ""}${piece.name}` : "Nicht mehr vorhanden"}>
      {piece?.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={piece.imageUrl} alt={piece.name} className="h-full w-full object-contain p-0.5" />
      ) : (
        <div className="flex h-full items-center justify-center">
          <Shirt aria-hidden className="h-4 w-4 text-line-strong" strokeWidth={1} />
        </div>
      )}
    </div>
  );
}

/** Nachvollziehbare Bewertung: Punkte je Bestandteil, Begründungen, Beispiel-Outfits und Ähnliches. */
export function AssessmentPanel({ data, pieces, newImageUrl }: { data: AssessmentData; pieces: Record<string, PieceView>; newImageUrl?: string | null }) {
  const similar = data.similarIds.map((id) => pieces[id]).filter(Boolean);
  return (
    <div className="space-y-6">
      <ScoreBadge score={data.score} />

      {data.parts.length > 0 && (
        <dl className="space-y-2.5">
          {data.parts.map((p) => (
            <div key={p.label}>
              <div className="flex justify-between text-xs">
                <dt className="text-ink-soft">{p.label}</dt>
                <dd className="text-muted tabular-nums">{p.points} / {p.max}</dd>
              </div>
              <div className="mt-1 h-1 overflow-hidden rounded-full bg-line">
                <div className="h-full bg-ink" style={{ width: `${(p.points / p.max) * 100}%` }} />
              </div>
            </div>
          ))}
        </dl>
      )}

      <ul className="space-y-1.5 text-sm leading-relaxed text-ink-soft">
        {data.reasons.map((r) => (
          <li key={r}>– {r}</li>
        ))}
      </ul>

      {data.examples.length > 0 && (
        <div>
          <p className="eyebrow mb-3">Beispiel-Outfits mit dem neuen Teil</p>
          <ul className="space-y-3">
            {data.examples.map((ids) => (
              <li key={ids.join("-")} className="flex items-center gap-2">
                <div className="h-16 w-12 shrink-0 overflow-hidden rounded-sm border border-ink bg-photo" title="Neues Teil">
                  {newImageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={newImageUrl} alt="Neues Teil" className="h-full w-full object-contain p-0.5" />
                  ) : (
                    <div className="flex h-full items-center justify-center text-[10px] text-muted">neu</div>
                  )}
                </div>
                <Plus aria-hidden className="h-3 w-3 text-muted" />
                {ids.map((id) => (
                  <Thumb key={id} piece={pieces[id]} />
                ))}
              </li>
            ))}
          </ul>
          {data.method && <p className="mt-3 text-xs text-muted">Gezählt: {data.method}. Passend heißt: Farben harmonieren (neutrale Farben zu allem, bunte Ton in Ton), Formalität höchstens eine Stufe auseinander, gemeinsame Jahreszeit.</p>}
        </div>
      )}

      {similar.length > 0 && (
        <div>
          <p className="eyebrow mb-3">Schon im Schrank</p>
          <ul className="flex flex-wrap gap-2">
            {similar.map((p) => (
              <li key={p.id}>
                <Link href={`/wardrobe/${p.id}`} className="block">
                  <Thumb piece={p} />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
