"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setMonthlyBudgetAction } from "@/app/(app)/shopping/actions";
import type { BudgetSummary } from "@/lib/db/shopping";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/input";

const eur = (n: number, currency = "EUR") => n.toLocaleString("de-DE", { style: "currency", currency });

/** Monatsbudget: Festlegen, Ausgaben laut Kaufdatum im Kleiderschrank, offene Wunschliste. */
export function BudgetCard({ budget }: { budget: BudgetSummary }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(budget.amount != null ? String(budget.amount).replace(".", ",") : "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function save(amount: number | null) {
    setError(null);
    start(async () => {
      const r = await setMonthlyBudgetAction(amount);
      if (!r.ok) setError(r.error);
      else {
        setEditing(false);
        router.refresh();
      }
    });
  }

  const remaining = budget.amount != null ? budget.amount - budget.spent : null;
  const ratio = budget.amount ? Math.min(1, budget.spent / budget.amount) : 0;

  return (
    <section aria-label="Budget" className="mb-10 grid gap-px overflow-hidden rounded-(--radius-card) border border-line bg-line sm:grid-cols-3">
      <div className="bg-surface p-5">
        <p className="eyebrow mb-2">Budget {budget.monthLabel}</p>
        {editing ? (
          <form
            className="space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              const n = Number(value.replace(/\./g, "").replace(",", "."));
              if (value.trim() === "") save(null);
              else if (!Number.isFinite(n) || n < 0) setError("Bitte einen gültigen Betrag angeben.");
              else save(Math.round(n * 100) / 100);
            }}
          >
            <Label htmlFor="budget-amount" className="sr-only">Monatsbudget in Euro</Label>
            <Input id="budget-amount" inputMode="decimal" autoFocus value={value} onChange={(e) => setValue(e.target.value)} placeholder="z. B. 150 (leer = kein Budget)" />
            <div className="flex gap-2">
              <Button size="sm" type="submit" disabled={pending}>Speichern</Button>
              <Button size="sm" variant="ghost" type="button" onClick={() => setEditing(false)}>Abbrechen</Button>
            </div>
            <FieldError>{error}</FieldError>
          </form>
        ) : budget.amount != null ? (
          <>
            <p className="font-display text-3xl text-ink tabular-nums">{eur(budget.amount, budget.currency)}</p>
            <button type="button" onClick={() => setEditing(true)} className="mt-1 text-xs text-muted underline-offset-4 hover:text-ink hover:underline">Ändern</button>
          </>
        ) : (
          <>
            <p className="text-sm text-muted">Kein Monatsbudget festgelegt.</p>
            <button type="button" onClick={() => setEditing(true)} className="mt-2 text-sm text-ink underline underline-offset-4">Budget festlegen</button>
          </>
        )}
      </div>
      <div className="bg-surface p-5">
        <p className="eyebrow mb-2">Ausgegeben</p>
        <p className="font-display text-3xl text-ink tabular-nums">{eur(budget.spent, budget.currency)}</p>
        {budget.amount != null && (
          <div className="mt-2 h-1 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ratio * 100)}>
            <div className="h-full bg-ink" style={{ width: `${ratio * 100}%` }} />
          </div>
        )}
        <p className="mt-2 text-xs leading-relaxed text-muted">
          {remaining != null && (remaining >= 0 ? `Noch ${eur(remaining, budget.currency)} frei. ` : `${eur(-remaining, budget.currency)} über Budget. `)}
          Laut Kaufdatum und -preis im Kleiderschrank.
          {budget.spentUnknown > 0 && ` ${budget.spentUnknown} Kauf${budget.spentUnknown === 1 ? "" : "e"} ohne Preis nicht enthalten.`}
        </p>
      </div>
      <div className="bg-surface p-5">
        <p className="eyebrow mb-2">Offene Wunschliste</p>
        <p className="font-display text-3xl text-ink tabular-nums">{eur(budget.wishlistTotal, budget.currency)}</p>
        <p className="mt-2 text-xs text-muted">
          Summe der Preise beim Hinzufügen.
          {budget.wishlistUnknown > 0 && ` ${budget.wishlistUnknown} Eintr${budget.wishlistUnknown === 1 ? "ag" : "äge"} ohne Preis nicht enthalten.`}
        </p>
      </div>
    </section>
  );
}
