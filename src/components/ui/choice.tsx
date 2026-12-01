"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

type Option<T extends string> = { value: T; label: string; hint?: string };
export const options = <T extends string>(o: Record<T, string | { label: string; hint: string }>): Option<T>[] =>
  (Object.entries(o) as [T, string | { label: string; hint: string }][]).map(([value, v]) => (typeof v === "string" ? { value, label: v } : { value, ...v }));

/** Einfachauswahl als Karten; erneutes Antippen hebt die Auswahl wieder auf. */
export function Choice<T extends string>({ label, items, value, onChange, columns = 2 }: { label: string; items: Option<T>[]; value: T | null | undefined; onChange: (v: T | null) => void; columns?: 2 | 3 }) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("grid gap-2", columns === 3 ? "grid-cols-2 sm:grid-cols-3" : "sm:grid-cols-2")}>
      {items.map((o) => {
        const on = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(on ? null : o.value)}
            className={cn(
              "flex min-h-12 items-start justify-between gap-3 rounded-(--radius-card) border px-4 py-3 text-left transition-colors",
              on ? "border-ink bg-surface" : "border-line bg-surface/60 hover:border-line-strong",
            )}
          >
            <span>
              <span className="block text-[15px] text-ink">{o.label}</span>
              {o.hint && <span className="mt-0.5 block text-xs text-muted">{o.hint}</span>}
            </span>
            <span aria-hidden className={cn("mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border", on ? "border-ink bg-ink text-on-ink" : "border-line-strong")}>
              {on && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Mehrfachauswahl als Chips. */
export function Toggles({ label, items, value, onChange }: { label: string; items: { value: string; label: string }[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {items.map((o) => {
        const on = value.some((v) => v.toLowerCase() === o.value.toLowerCase());
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((v) => v.toLowerCase() !== o.value.toLowerCase()) : [...value, o.value])}
            className={cn("h-9 rounded-full border px-3.5 text-sm transition-colors", on ? "border-ink bg-ink text-on-ink" : "border-line text-ink-soft hover:border-line-strong hover:text-ink")}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
