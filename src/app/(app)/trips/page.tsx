import type { Metadata } from "next";
import Link from "next/link";
import { Luggage } from "lucide-react";
import { TripForm } from "@/components/trips/trip-form";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth";
import { todayIn } from "@/lib/db/planning";
import { listTrips, tripDays } from "@/lib/db/trips";

export const metadata: Metadata = { title: "Reisen und Packlisten" };

const fmt = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("de-DE", { day: "numeric", month: "short", year: "numeric" });

export default async function TripsPage() {
  await requireUser();
  const trips = await listTrips();
  const today = todayIn(null);
  const upcoming = trips.filter((t) => t.end_date >= today).reverse();
  const past = trips.filter((t) => t.end_date < today);

  const list = (items: typeof trips) => (
    <ul className="divide-y divide-line rounded-(--radius-card) border border-line bg-surface">
      {items.map((t) => (
        <li key={t.id}>
          <Link href={`/trips/${t.id}`} className="flex items-center gap-4 px-5 py-4 hover:bg-sunken/60">
            <Luggage aria-hidden className="h-5 w-5 shrink-0 text-taupe" strokeWidth={1.25} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] text-ink">{t.destination}</p>
              <p className="text-xs text-muted">
                {fmt(t.start_date)} – {fmt(t.end_date)} · {tripDays(t)} Tag{tripDays(t) === 1 ? "" : "e"}
              </p>
            </div>
            <span className="text-xs text-muted tabular-nums">{t.total ? `${t.packed}/${t.total} gepackt` : "Keine Packliste"}</span>
          </Link>
        </li>
      ))}
    </ul>
  );

  return (
    <>
      <PageHeader
        eyebrow="Planung"
        title="Reisen und Packlisten"
        description="Mit möglichst wenigen Teilen möglichst viele Outfits: Die Packliste richtet sich nach Dauer, Wetter am Ziel, Anlässen und Gepäck."
      />
      <div className="grid gap-10 lg:grid-cols-[1fr_24rem]">
        <div className="space-y-8">
          {trips.length === 0 ? (
            <EmptyState icon={Luggage} title="Noch keine Reisen" description="Lege rechts deine nächste Reise an – danach erstellt die App eine abhakbare Packliste aus deinem Kleiderschrank." />
          ) : (
            <>
              {upcoming.length > 0 && (
                <section>
                  <h2 className="mb-3 font-display text-xl text-ink">Bevorstehend</h2>
                  {list(upcoming)}
                </section>
              )}
              {past.length > 0 && (
                <section>
                  <h2 className="mb-3 font-display text-xl text-ink">Vergangen</h2>
                  {list(past)}
                </section>
              )}
            </>
          )}
        </div>
        <section aria-labelledby="new-trip" className="rounded-(--radius-card) border border-line bg-surface p-6">
          <h2 id="new-trip" className="mb-5 font-display text-2xl text-ink">Neue Reise</h2>
          <TripForm />
        </section>
      </div>
    </>
  );
}
