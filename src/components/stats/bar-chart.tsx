"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

export type Bar = { key: string; label: string; value: number; display: string; note?: string };

/**
 * Säulendiagramm für eine Reihe (eine Farbe: Tinte). Dünne Säulen mit abgerundetem Ende,
 * 2-px-Abstand, ruhige Grundlinie, Tooltip bei Hover/Fokus und Tabellenansicht.
 */
export function BarChart({ bars, title, unit, empty }: { bars: Bar[]; title: string; unit: string; empty: string }) {
  const [active, setActive] = useState<string | null>(null);
  const max = Math.max(...bars.map((b) => b.value), 0);
  const current = bars.find((b) => b.key === active);

  if (max === 0) return <p className="py-8 text-center text-sm text-muted">{empty}</p>;

  return (
    <figure className="space-y-3">
      <figcaption className="sr-only">{title}</figcaption>
      <div className="relative">
        <div className="flex h-36 items-end gap-0.5 border-b border-line" role="list" aria-label={title}>
          {bars.map((b) => (
            <button
              key={b.key}
              type="button"
              role="listitem"
              aria-label={`${b.label}: ${b.display}${b.note ? `, ${b.note}` : ""}`}
              onMouseEnter={() => setActive(b.key)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => setActive(b.key)}
              onBlur={() => setActive(null)}
              className="group flex h-full flex-1 items-end justify-center outline-none"
            >
              <span
                className={cn("block w-full max-w-6 rounded-t-[4px] bg-ink transition-opacity", active && active !== b.key && "opacity-35", b.value === 0 && "bg-transparent")}
                style={{ height: `${(b.value / max) * 100}%` }}
              />
            </button>
          ))}
        </div>
        {current && (
          <div role="status" className="pointer-events-none absolute -top-2 right-0 rounded-sm border border-line bg-surface px-2.5 py-1.5 text-xs shadow-sm">
            <span className="text-muted">{current.label}: </span>
            <span className="text-ink tabular-nums">{current.display}</span>
            {current.note && <span className="text-muted"> · {current.note}</span>}
          </div>
        )}
        <div className="mt-1.5 flex gap-0.5 text-[10px] text-muted">
          {bars.map((b, i) => (
            <span key={b.key} className="flex-1 text-center">{i % 2 === bars.length % 2 ? "" : b.label}</span>
          ))}
        </div>
      </div>
      <details className="text-xs text-muted">
        <summary className="cursor-pointer hover:text-ink">Als Tabelle</summary>
        <table className="mt-2 w-full text-left">
          <thead>
            <tr className="border-b border-line"><th className="py-1 font-normal">Monat</th><th className="py-1 text-right font-normal">{unit}</th></tr>
          </thead>
          <tbody>
            {bars.map((b) => (
              <tr key={b.key} className="border-b border-line/60">
                <td className="py-1 text-ink-soft">{b.label}</td>
                <td className="py-1 text-right text-ink tabular-nums">{b.display}{b.note ? ` (${b.note})` : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
