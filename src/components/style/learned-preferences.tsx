"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import {
  addLearnedPreference, deleteLearnedPreference, learnFromFeedbackAction, setLearnedPreferenceActive, updateLearnedPreference,
} from "@/app/(app)/style-profile/actions";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { FieldError, Input, Label } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { LEARNED_KINDS, type LearnedKind } from "@/lib/style/schema";
import { cn } from "@/lib/utils";

export type LearnedRow = {
  id: string;
  kind: LearnedKind;
  statement: string;
  weight: number;
  confidence: number;
  evidence_count: number;
  source: string;
  is_active: boolean;
  user_edited: boolean;
};

const SOURCES: Record<string, string> = { feedback: "aus Feedback", chat: "aus dem Stylist-Chat", manual: "selbst eingetragen", usage: "aus Nutzung" };

function weightLabel(w: number) {
  if (w >= 0.6) return "starke Vorliebe";
  if (w > 0) return "Vorliebe";
  if (w <= -0.6) return "starke Abneigung";
  if (w < 0) return "Abneigung";
  return "neutral";
}

export function LearnedPreferences({ rows, unprocessed, aiAvailable }: { rows: LearnedRow[]; unprocessed: number; aiAvailable: boolean }) {
  const router = useRouter();
  const [edit, setEdit] = useState<null | { id?: string; kind: LearnedKind; statement: string; weight: number }>(null);
  const [toDelete, setToDelete] = useState<LearnedRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) setError(r.error ?? "Aktion fehlgeschlagen.");
      else {
        setError(null);
        after?.();
        router.refresh();
      }
    });

  return (
    <section aria-labelledby="lp-h" className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="lp-h" className="font-display text-2xl text-ink">Gelernte Präferenzen</h2>
          <p className="mt-1 max-w-xl text-sm text-muted">
            Was die App aus deinem Feedback abgeleitet hat. Du kannst jede Präferenz korrigieren, pausieren oder löschen – korrigierte Einträge
            werden nicht mehr automatisch verändert.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => setEdit({ kind: "other", statement: "", weight: 0.5 })}>
            <Plus aria-hidden className="h-3.5 w-3.5" strokeWidth={1.5} /> Eintragen
          </Button>
          <Button
            size="sm"
            disabled={!aiAvailable || unprocessed === 0 || pending}
            title={!aiAvailable ? "Benötigt die Claude API" : unprocessed === 0 ? "Kein neues Feedback" : undefined}
            onClick={() =>
              start(async () => {
                setInfo(null);
                const r = await learnFromFeedbackAction();
                if (!r.ok) setError(r.error);
                else {
                  setError(null);
                  setInfo(`${r.data.processed} Feedback-Einträge ausgewertet: ${r.data.created} neu, ${r.data.updated} aktualisiert.`);
                  router.refresh();
                }
              })
            }
          >
            <Sparkles aria-hidden className="h-3.5 w-3.5" strokeWidth={1.5} />
            Aus Feedback lernen{unprocessed > 0 ? ` (${unprocessed})` : ""}
          </Button>
        </div>
      </div>
      {!aiAvailable && unprocessed > 0 && (
        <p className="text-sm text-muted">{unprocessed} Feedback-Einträge warten auf Auswertung – dafür wird die Claude API benötigt.</p>
      )}
      {info && <p role="status" className="text-sm text-success">{info}</p>}
      <FieldError>{error}</FieldError>

      {rows.length === 0 ? (
        <p className="rounded-(--radius-card) border border-dashed border-line-strong p-6 text-sm text-muted">
          Noch keine Präferenzen. Bewerte Outfits mit „Gefällt mir“ bzw. „Eher nicht“ – daraus entstehen hier nachvollziehbare Einträge.
        </p>
      ) : (
        <ul className="divide-y divide-line rounded-(--radius-card) border border-line bg-surface">
          {rows.map((p) => (
            <li key={p.id} className={cn("flex flex-wrap items-center gap-3 px-4 py-3", !p.is_active && "opacity-60")}>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] text-ink">{p.statement}</p>
                <p className="mt-0.5 text-xs text-muted">
                  {LEARNED_KINDS[p.kind]} · {weightLabel(p.weight)} · {SOURCES[p.source] ?? p.source}
                  {p.source === "feedback" && ` · ${p.evidence_count}× bestätigt · Sicherheit ${Math.round(p.confidence * 100)} %`}
                  {p.user_edited && " · von dir angepasst"}
                </p>
              </div>
              <label className="flex items-center gap-2 text-xs text-ink-soft">
                <input type="checkbox" checked={p.is_active} disabled={pending} onChange={(e) => run(() => setLearnedPreferenceActive(p.id, e.target.checked))} className="h-4 w-4 accent-current" />
                aktiv
              </label>
              <button type="button" aria-label="Bearbeiten" onClick={() => setEdit({ id: p.id, kind: p.kind, statement: p.statement, weight: p.weight })} className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-sunken hover:text-ink">
                <Pencil aria-hidden className="h-4 w-4" strokeWidth={1.5} />
              </button>
              <button type="button" aria-label="Löschen" onClick={() => setToDelete(p)} className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-sunken hover:text-ink">
                <Trash2 aria-hidden className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <Dialog
        open={edit !== null}
        onClose={() => setEdit(null)}
        title={edit?.id ? "Präferenz bearbeiten" : "Präferenz eintragen"}
        footer={
          <>
            <Button variant="ghost" onClick={() => setEdit(null)}>Abbrechen</Button>
            <Button
              disabled={pending || !edit?.statement.trim()}
              onClick={() => {
                if (!edit) return;
                const payload = { kind: edit.kind, statement: edit.statement, weight: edit.weight };
                run(() => (edit.id ? updateLearnedPreference(edit.id, payload) : addLearnedPreference(payload)), () => setEdit(null));
              }}
            >
              Speichern
            </Button>
          </>
        }
      >
        {edit && (
          <div className="space-y-4">
            <div>
              <Label htmlFor="lp-statement">Aussage</Label>
              <Input id="lp-statement" value={edit.statement} maxLength={500} onChange={(e) => setEdit({ ...edit, statement: e.target.value })} placeholder="z. B. Mag Navy mit Grau kombiniert" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="lp-kind">Art</Label>
                <Select id="lp-kind" value={edit.kind} onChange={(e) => setEdit({ ...edit, kind: e.target.value as LearnedKind })}>
                  {Object.entries(LEARNED_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </Select>
              </div>
              <div>
                <Label htmlFor="lp-weight">Gewichtung</Label>
                <Select id="lp-weight" value={String(edit.weight >= 0.6 ? 1 : edit.weight > 0 ? 0.5 : edit.weight <= -0.6 ? -1 : edit.weight < 0 ? -0.5 : 0)} onChange={(e) => setEdit({ ...edit, weight: Number(e.target.value) })}>
                  <option value="1">Starke Vorliebe</option>
                  <option value="0.5">Vorliebe</option>
                  <option value="0">Neutral</option>
                  <option value="-0.5">Abneigung</option>
                  <option value="-1">Starke Abneigung</option>
                </Select>
              </div>
            </div>
            <FieldError>{error}</FieldError>
          </div>
        )}
      </Dialog>

      <ConfirmDialog
        open={toDelete !== null}
        onClose={() => setToDelete(null)}
        pending={pending}
        title="Präferenz löschen?"
        description={`„${toDelete?.statement}“ wird gelöscht und bei Vorschlägen nicht mehr berücksichtigt.`}
        confirmLabel="Löschen"
        onConfirm={() => toDelete && run(() => deleteLearnedPreference(toDelete.id), () => setToDelete(null))}
      />
    </section>
  );
}
