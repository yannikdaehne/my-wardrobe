import type { Metadata } from "next";
import Link from "next/link";
import { Shirt } from "lucide-react";
import { BarChart } from "@/components/stats/bar-chart";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth";
import { getStatsView, type StatsPiece } from "@/lib/db/stats";

export const metadata: Metadata = { title: "Statistiken" };

const eur = (n: number) => n.toLocaleString("de-DE", { style: "currency", currency: "EUR" });
const monthLabel = (m: string) => new Date(`${m}-15T12:00:00`).toLocaleDateString("de-DE", { month: "short" });

function PieceRow({ p, right }: { p: StatsPiece; right: string }) {
  return (
    <li>
      <Link href={`/wardrobe/${p.id}`} className="flex items-center gap-3 py-2 hover:bg-sunken/50">
        <span className="h-12 w-10 shrink-0 overflow-hidden rounded-sm border border-line bg-photo">
          {p.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.imageUrl} alt="" className="h-full w-full object-contain p-0.5" />
          ) : (
            <Shirt aria-hidden className="m-auto mt-3.5 h-4 w-4 text-line-strong" strokeWidth={1} />
          )}
        </span>
        <span className="min-w-0 flex-1 truncate text-sm text-ink">
          {p.brand ? <span className="text-muted">{p.brand} · </span> : null}
          {p.name}
        </span>
        <span className="shrink-0 text-sm text-ink-soft tabular-nums">{right}</span>
      </Link>
    </li>
  );
}

function Panel({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-(--radius-card) border border-line bg-surface p-5 md:p-6">
      <h2 className="font-display text-xl text-ink">{title}</h2>
      {note && <p className="mt-1 text-xs leading-relaxed text-muted">{note}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export default async function StatsPage() {
  await requireUser();
  const s = await getStatsView();
  const p = (id: string) => s.pieces[id];

  return (
    <>
      <PageHeader eyebrow="Auswertung" title="Statistiken" description="Wie gut nutzt du deinen Kleiderschrank? Alle Werte aus deinen Daten berechnet – unbekannte Preise zählen nie als 0." />

      <dl className="mb-10 grid grid-cols-2 gap-px overflow-hidden rounded-(--radius-card) border border-line bg-line md:grid-cols-4">
        {[
          { label: "Wert des Schranks", value: eur(s.totalValue), note: s.priceUnknown ? `${s.priceUnknown} Teil${s.priceUnknown === 1 ? "" : "e"} ohne Preis` : "alle Preise bekannt" },
          { label: "Ø Kosten pro Tragen", value: s.avgCpw != null ? eur(s.avgCpw) : "–", note: "über getragene Teile mit Preis" },
          { label: "Genutzt (90 Tage)", value: s.utilization != null ? `${Math.round(s.utilization * 100)} %` : "–", note: `von ${s.items} Teilen getragen` },
          { label: "Outfits (30 Tage)", value: String(s.wearsLast30), note: "bestätigte Trage-Einträge" },
        ].map((k) => (
          <div key={k.label} className="bg-surface p-5">
            <dt className="eyebrow">{k.label}</dt>
            <dd className="mt-3 font-display text-3xl text-ink tabular-nums">{k.value}</dd>
            <dd className="mt-1 text-xs text-muted">{k.note}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Getragene Outfits je Monat" note="Bestätigte Trage-Einträge der letzten 12 Monate.">
          <BarChart
            title="Getragene Outfits je Monat"
            unit="Outfits"
            empty="Noch keine Trage-Einträge. Bestätige „Getragen“ im Kalender oder beim Outfit."
            bars={s.wearsByMonth.map((m) => ({ key: m.month, label: monthLabel(m.month), value: m.outfits, display: String(m.outfits) }))}
          />
        </Panel>
        <Panel title="Ausgaben je Monat" note="Laut Kaufdatum und -preis im Kleiderschrank, letzte 12 Monate.">
          <BarChart
            title="Ausgaben je Monat"
            unit="Ausgaben"
            empty="Keine Käufe mit Kaufdatum in den letzten 12 Monaten."
            bars={s.spendByMonth.map((m) => ({ key: m.month, label: monthLabel(m.month), value: m.amount, display: eur(m.amount), note: m.unknown ? `${m.unknown} ohne Preis` : undefined }))}
          />
        </Panel>

        <Panel title="Kosten pro Tragen" note="Kaufpreis ÷ Anzahl Tragen. Nur Teile mit Preis, die mindestens einmal getragen wurden.">
          {s.cpwBest.length === 0 ? (
            <p className="text-sm text-muted">Noch keine Teile mit Preis und Trage-Einträgen.</p>
          ) : (
            <div className="space-y-5">
              <div>
                <p className="eyebrow mb-1">Am besten genutzt</p>
                <ul className="divide-y divide-line">{s.cpwBest.map((c) => p(c.id) && <PieceRow key={c.id} p={p(c.id)} right={`${eur(c.cpw)} · ${c.wears}×`} />)}</ul>
              </div>
              {s.cpwWorst.length > 0 && (
                <div>
                  <p className="eyebrow mb-1">Teuerste pro Tragen</p>
                  <ul className="divide-y divide-line">{s.cpwWorst.map((c) => p(c.id) && <PieceRow key={c.id} p={p(c.id)} right={`${eur(c.cpw)} · ${c.wears}×`} />)}</ul>
                </div>
              )}
            </div>
          )}
        </Panel>

        <Panel title="Getragen nach Kategorie" note="Anteil an allen getragenen Teilen der letzten 90 Tage.">
          {s.categoryWears.length === 0 ? (
            <p className="text-sm text-muted">In den letzten 90 Tagen wurde nichts als getragen bestätigt.</p>
          ) : (
            <ul className="space-y-2.5">
              {s.categoryWears.map((c) => (
                <li key={c.category} title={`${c.category}: ${c.wears}× getragen`}>
                  <div className="flex justify-between text-xs">
                    <span className="text-ink-soft">{c.category}</span>
                    <span className="text-muted tabular-nums">{Math.round(c.share * 100)} % · {c.wears}×</span>
                  </div>
                  <div className="mt-1 h-1 rounded-full bg-line">
                    <div className="h-full rounded-full bg-ink" style={{ width: `${c.share * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
          {s.mostWorn.length > 0 && (
            <div className="mt-6">
              <p className="eyebrow mb-1">Am häufigsten getragen</p>
              <ul className="divide-y divide-line">{s.mostWorn.map((m) => p(m.id) && <PieceRow key={m.id} p={p(m.id)} right={`${m.wears}×`} />)}</ul>
            </div>
          )}
          {s.topOutfits.length > 0 && (
            <div className="mt-6">
              <p className="eyebrow mb-1">Lieblings-Outfits</p>
              <ul className="space-y-1 text-sm">
                {s.topOutfits.map((o) => (
                  <li key={o.id} className="flex justify-between gap-3">
                    <Link href={`/outfits/${o.id}`} className="truncate text-ink hover:underline underline-offset-4">{o.name}</Link>
                    <span className="text-ink-soft tabular-nums">{o.wears}×</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Panel>

        <Panel
          title="Noch nie getragen"
          note={s.neverWorn.count ? `${s.neverWorn.count} Teil${s.neverWorn.count === 1 ? "" : "e"}${s.neverWorn.value ? ` · ${eur(s.neverWorn.value)} ungenutzter Wert (nur bekannte Preise)` : ""}` : undefined}
        >
          {s.neverWorn.count === 0 ? (
            <p className="text-sm text-muted">Jedes Teil wurde mindestens einmal getragen.</p>
          ) : (
            <ul className="divide-y divide-line">{s.neverWorn.ids.slice(0, 8).map((id) => p(id) && <PieceRow key={id} p={p(id)} right={p(id).price != null ? eur(p(id).price!) : "Preis unbekannt"} />)}</ul>
          )}
        </Panel>

        <Panel title="Lange nicht getragen" note="Seit mindestens 90 Tagen nicht getragen (Teile, die erst kürzer im Schrank sind, ausgenommen). Kandidaten zum Kombinieren, Verleihen oder Aussortieren.">
          {s.dormant.count === 0 ? (
            <p className="text-sm text-muted">Nichts liegt länger als 90 Tage ungenutzt.</p>
          ) : (
            <ul className="divide-y divide-line">
              {s.dormant.ids.slice(0, 8).map((id) => p(id) && <PieceRow key={id} p={p(id)} right={p(id).lastWorn ? `zuletzt ${new Date(`${p(id).lastWorn}T12:00:00`).toLocaleDateString("de-DE")}` : "nie"} />)}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
