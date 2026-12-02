import Link from "next/link";
import type { AnalysisView } from "@/lib/db/shopping";
import { COLORS, FORMALITY } from "@/lib/wardrobe/vocabulary";
import { cn } from "@/lib/utils";

const SEVERITY: Record<string, { label: string; dot: string }> = {
  high: { label: "Wichtig", dot: "bg-danger" },
  medium: { label: "Sinnvoll", dot: "bg-taupe" },
  low: { label: "Hinweis", dot: "bg-line-strong" },
};

/** Schrank-Check: Kennzahlen, die wichtigsten Hinweise, fehlende Angaben und Überschneidungen. */
export function WardrobeAnalysis({ view }: { view: AnalysisView }) {
  const a = view.analysis;
  if (a.total === 0) {
    return (
      <section className="rounded-(--radius-card) border border-dashed border-line-strong p-8 text-center text-sm text-muted">
        Erfasse zuerst ein paar Teile im <Link href="/wardrobe/new" className="text-ink underline underline-offset-4">Kleiderschrank</Link> – dann zeigt die Analyse Lücken und sinnvolle Ergänzungen.
      </section>
    );
  }
  const maxSlot = Math.max(...a.bySlot.map((r) => Math.max(r.count, r.min ?? 0)), 1);
  const maxFormality = Math.max(...a.formality.map((f) => f.count), 1);

  return (
    <div className="space-y-10">
      <div className="grid gap-px overflow-hidden rounded-(--radius-card) border border-line bg-line lg:grid-cols-3">
        <div className="bg-surface p-6">
          <p className="eyebrow mb-2">Vollständige Outfits</p>
          <p className="font-display text-4xl text-ink tabular-nums">{a.outfitCount.toLocaleString("de-DE")}{a.outfitCountCapped ? "+" : ""}</p>
          <p className="mt-1 text-xs text-muted">Oberteil + Hose/Rock + Schuhe (bzw. Anzug/Kleid + Schuhe), die zueinander passen – aus {a.total} Teilen gezählt.</p>
          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
            {a.outfitsBySeason.map((s) => (
              <div key={s.season} className="flex justify-between">
                <dt className="text-muted">{s.label}</dt>
                <dd className={cn("tabular-nums", s.count === 0 ? "text-danger" : "text-ink")}>{s.count.toLocaleString("de-DE")}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="bg-surface p-6">
          <p className="eyebrow mb-3">Bereiche</p>
          <ul className="space-y-2.5">
            {a.bySlot.map((r) => (
              <li key={r.slot}>
                <div className="flex justify-between text-xs">
                  <span className="text-ink-soft">{r.label}</span>
                  <span className={cn("tabular-nums", r.min != null && r.count < r.min ? "text-danger" : "text-muted")}>
                    {r.count}{r.min != null ? ` / mind. ${r.min}` : ""}
                  </span>
                </div>
                <div className="relative mt-1 h-1 rounded-full bg-line">
                  <div className="h-full rounded-full bg-ink" style={{ width: `${(r.count / maxSlot) * 100}%` }} />
                  {r.min != null && <span aria-hidden className="absolute -top-0.5 h-2 w-px bg-taupe" style={{ left: `${(r.min / maxSlot) * 100}%` }} />}
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="bg-surface p-6">
          <p className="eyebrow mb-3">Farben</p>
          <div className="flex h-3 overflow-hidden rounded-full border border-line" role="img" aria-label="Farbverteilung">
            {a.colors.map((c) => (
              <span key={c.color} title={`${c.color}: ${c.count}`} style={{ width: `${c.share * 100}%`, background: COLORS[c.color] ?? "var(--line-strong)" }} />
            ))}
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-soft">
            {a.colors.slice(0, 8).map((c) => (
              <li key={c.color} className="flex items-center gap-1.5">
                <span aria-hidden className="h-2.5 w-2.5 rounded-full border border-line" style={{ background: COLORS[c.color] ?? "var(--line-strong)" }} />
                {c.color} {Math.round(c.share * 100)} %
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">
            {a.neutralShare != null ? `${Math.round(a.neutralShare * 100)} % neutrale Farben.` : ""}
            {a.unknownColor ? ` ${a.unknownColor} Teil${a.unknownColor === 1 ? "" : "e"} ohne Farbangabe.` : ""}
          </p>
          <p className="eyebrow mt-5 mb-2">Formalität</p>
          <div className="flex h-10 items-end gap-1.5">
            {a.formality.map((f) => (
              <div key={f.level} className="flex flex-1 flex-col items-center gap-1" title={`${f.level} · ${FORMALITY[f.level as keyof typeof FORMALITY]}: ${f.count}`}>
                <div className="w-full rounded-t-sm bg-ink" style={{ height: `${Math.max(2, (f.count / maxFormality) * 32)}px`, opacity: f.count ? 1 : 0.15 }} />
                <span className="text-[10px] text-muted">{f.level}</span>
              </div>
            ))}
          </div>
          {a.unknownFormality > 0 && <p className="mt-1 text-xs text-muted">{a.unknownFormality} ohne Angabe.</p>}
        </div>
      </div>

      <div className="grid gap-10 lg:grid-cols-2">
        <section>
          <h3 className="mb-4 font-display text-xl text-ink">Lücken</h3>
          {view.gaps.length === 0 ? (
            <p className="text-sm text-muted">Keine auffälligen Lücken – die Grundbereiche sind besetzt.</p>
          ) : (
            <ul className="space-y-2.5">
              {view.gaps.map((g) => (
                <li key={g.key} className="flex items-start gap-3 text-sm text-ink-soft">
                  <span aria-hidden className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", SEVERITY[g.severity].dot)} />
                  <span>
                    <span className="sr-only">{SEVERITY[g.severity].label}: </span>
                    {g.text}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section>
          <h3 className="mb-4 font-display text-xl text-ink">Überschneidungen</h3>
          {a.overlaps.length === 0 ? (
            <p className="text-sm text-muted">Keine Häufungen gleicher Teile in gleicher Farbe.</p>
          ) : (
            <ul className="space-y-4">
              {a.overlaps.slice(0, 5).map((o) => (
                <li key={`${o.label}-${o.color}`}>
                  <p className="text-sm text-ink-soft">
                    {o.ids.length}× {o.label} in {o.color}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {o.ids.slice(0, 8).map((id) => {
                      const p = view.pieces[id];
                      return (
                        <Link key={id} href={`/wardrobe/${id}`} title={p?.name} className="block h-14 w-11 overflow-hidden rounded-sm border border-line bg-photo">
                          {p?.imageUrl && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={p.imageUrl} alt={p.name} className="h-full w-full object-contain p-0.5" />
                          )}
                        </Link>
                      );
                    })}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

{(() => {
        const q = view.quality;
        const missing = [
          q.noFormality ? `${q.noFormality} ohne Formalität` : null,
          q.noSeason ? `${q.noSeason} ohne Jahreszeit` : null,
          q.noColor ? `${q.noColor} ohne Farbe` : null,
        ].filter(Boolean);
        return missing.length ? (
          <p className="rounded-sm bg-sand/15 px-4 py-3 text-sm text-ink-soft">
            Genauer wird es mit vollständigen Angaben: {missing.join(", ")} (von {q.total} Teilen). Ergänzen kannst du sie in der{" "}
            <Link href="/wardrobe" className="underline underline-offset-4 hover:text-ink">Detailansicht der Teile</Link> unter „Bearbeiten“.
          </p>
        ) : null;
      })()}
    </div>
  );
}
