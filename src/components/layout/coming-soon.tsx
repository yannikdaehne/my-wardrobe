import type { LucideIcon } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { PhaseBadge } from "@/components/ui/badge";

/**
 * Ehrlicher Platzhalter für Bereiche späterer Entwicklungsphasen:
 * zeigt klar an, dass die Funktion noch nicht verfügbar ist, und was sie leisten wird.
 */
export function ComingSoon({
  title,
  phase,
  icon: Icon,
  summary,
  features,
}: {
  title: string;
  phase: number;
  icon: LucideIcon;
  summary: string;
  features: string[];
}) {
  return (
    <>
      <PageHeader eyebrow="Noch nicht verfügbar" title={title} description={summary} actions={<PhaseBadge phase={phase} />} />
      <section className="grid gap-px overflow-hidden rounded-(--radius-card) border border-line bg-line md:grid-cols-[1fr_1.4fr]">
        <div className="flex flex-col justify-between bg-surface p-8">
          <Icon aria-hidden className="h-8 w-8 text-taupe" strokeWidth={1} />
          <p className="mt-10 text-sm leading-relaxed text-muted">
            Dieser Bereich wird in Entwicklungsphase {phase} umgesetzt. Bis dahin sind hier bewusst keine
            Schaltflächen ohne Funktion vorhanden.
          </p>
        </div>
        <div className="bg-surface p-8">
          <p className="eyebrow mb-4">Geplanter Umfang</p>
          <ul className="space-y-3">
            {features.map((f) => (
              <li key={f} className="flex gap-3 text-[15px] leading-snug text-ink-soft">
                <span aria-hidden className="mt-2 h-px w-3 shrink-0 bg-taupe" />
                {f}
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
