"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Plus, Shirt, Sparkles, X } from "lucide-react";
import {
  addPackingEntryAction, createEmptyPackingListAction, generatePackingListAction, removePackingEntryAction, togglePackedAction,
} from "@/app/(app)/trips/actions";
import type { PackingEntry } from "@/lib/db/trips";
import { countPackedOutfits, type Quantities, SLOT_LABEL } from "@/lib/planning/packing";
import type { Slot } from "@/lib/outfits/slots";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";

type WardrobeOption = { id: string; name: string; brand: string | null; imageUrl: string | null; slot: Slot; status: string };

const ORDER: Slot[] = ["one_piece", "outerwear", "mid_layer", "top", "bottom", "belt", "shoes"];

/** Abhakbare Packliste mit Fortschritt, Outfit-Zählung und Vergleich mit den empfohlenen Mengen. */
export function PackingBoard({
  tripId,
  list,
  quantities,
  wardrobe,
}: {
  tripId: string;
  list: { id: string; entries: PackingEntry[] } | null;
  quantities: Quantities;
  wardrobe: WardrobeOption[];
}) {
  const router = useRouter();
  const [packed, setPacked] = useState<Record<string, boolean>>({});
  const [confirm, setConfirm] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [addItem, setAddItem] = useState("");
  const [label, setLabel] = useState("");
  const [pending, start] = useTransition();

  const entries = useMemo(() => (list?.entries ?? []).map((e) => ({ ...e, isPacked: packed[e.id] ?? e.isPacked })), [list, packed]);
  const clothing = entries.filter((e) => e.itemId && e.slot);
  const other = entries.filter((e) => !e.itemId || !e.slot);
  const done = entries.filter((e) => e.isPacked).length;
  const outfits = countPackedOutfits(clothing.map((e) => ({ slot: e.slot as Slot, primary_color: e.primary_color, formality: e.formality, seasons: e.seasons })));

  function run(task: () => Promise<{ ok: boolean; error?: string; data?: unknown }>, success?: (d: unknown) => string | null) {
    setError(null);
    setMessage(null);
    start(async () => {
      const r = await task();
      if (!r.ok) setError(r.error ?? "Fehler");
      else if (success) setMessage(success(r.data));
      router.refresh();
    });
  }

  function generate() {
    setConfirm(false);
    run(
      () => generatePackingListAction(tripId),
      (d) => {
        const r = d as { outfits: number; missing: { slot: string; needed: number; found: number }[] };
        const miss = r.missing.map((m) => `${SLOT_LABEL[m.slot as Slot] ?? m.slot}: ${m.found} von ${m.needed}`).join(", ");
        return `Packliste erstellt – ergibt ${r.outfits === 1 ? "1 vollständiges Outfit" : `${r.outfits} vollständige Outfits`}.${miss ? ` Nicht genug passende Teile im Schrank: ${miss}.` : ""}`;
      },
    );
  }

  function toggle(e: PackingEntry, value: boolean) {
    setPacked((p) => ({ ...p, [e.id]: value }));
    start(async () => {
      const r = await togglePackedAction(e.id, value);
      if (!r.ok) {
        setPacked((p) => ({ ...p, [e.id]: !value }));
        setError(r.error);
      }
    });
  }

  const inList = new Set(clothing.map((e) => e.itemId));
  const options = wardrobe.filter((w) => !inList.has(w.id) && w.status !== "archived" && ORDER.includes(w.slot));

  const row = (e: PackingEntry) => (
    <li key={e.id} className={cn("flex items-center gap-3 px-4 py-2.5", e.isPacked && "opacity-55")}>
      <input type="checkbox" checked={e.isPacked} onChange={(ev) => toggle(e, ev.target.checked)} aria-label={`${e.label} gepackt`} className="h-4 w-4 shrink-0 accent-(--ink)" />
      {e.itemId && (
        <span className="h-12 w-10 shrink-0 overflow-hidden rounded-sm border border-line bg-photo">
          {e.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={e.imageUrl} alt="" className="h-full w-full object-contain p-0.5" />
          ) : (
            <Shirt aria-hidden className="m-auto mt-3.5 h-4 w-4 text-line-strong" strokeWidth={1} />
          )}
        </span>
      )}
      <span className={cn("min-w-0 flex-1 text-sm text-ink", e.isPacked && "line-through")}>
        {e.brand ? <span className="text-muted">{e.brand} · </span> : null}
        {e.label}
        {e.quantity > 1 && <span className="text-muted"> × {e.quantity}</span>}
      </span>
      <button type="button" aria-label={`${e.label} entfernen`} onClick={() => run(() => removePackingEntryAction(tripId, e.id))} className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:text-ink">
        <X aria-hidden className="h-3.5 w-3.5" />
      </button>
    </li>
  );

  return (
    <section aria-labelledby="packing-title" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="packing-title" className="font-display text-3xl text-ink">Packliste</h2>
          {list && (
            <p className="mt-1 text-sm text-muted">
              {done} von {entries.length} gepackt · {outfits === 1 ? "1 vollständiges Outfit" : `${outfits} vollständige Outfits`} aus der eingepackten Kleidung
            </p>
          )}
        </div>
        <div className="flex gap-2">
          <Button onClick={() => (list?.entries.length ? setConfirm(true) : generate())} disabled={pending}>
            <Sparkles aria-hidden className="h-4 w-4" strokeWidth={1.5} /> {list?.entries.length ? "Neu erstellen" : "Packliste erstellen"}
          </Button>
          {!list && (
            <Button variant="ghost" onClick={() => run(() => createEmptyPackingListAction(tripId))} disabled={pending}>Leere Liste</Button>
          )}
        </div>
      </div>

      {(message || error) && <p role="status" className={cn("rounded-sm border border-line bg-surface px-4 py-3 text-sm", error ? "text-danger" : "text-ink-soft")}>{error ?? message}</p>}

      {entries.length > 0 && (
        <div className="h-1 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={entries.length} aria-valuenow={done}>
          <div className="h-full bg-ink transition-[width] duration-500" style={{ width: `${(done / entries.length) * 100}%` }} />
        </div>
      )}

      {list && (
        <div className="grid gap-8 lg:grid-cols-[1fr_18rem]">
          <div className="space-y-6">
            {ORDER.map((slot) => {
              const group = clothing.filter((e) => e.slot === slot);
              if (!group.length) return null;
              return (
                <div key={slot}>
                  <p className="eyebrow mb-2">{SLOT_LABEL[slot] ?? slot}</p>
                  <ul className="divide-y divide-line rounded-(--radius-card) border border-line bg-surface">{group.map(row)}</ul>
                </div>
              );
            })}
            {other.length > 0 && (
              <div>
                <p className="eyebrow mb-2">Außerdem</p>
                <ul className="divide-y divide-line rounded-(--radius-card) border border-line bg-surface">{other.map(row)}</ul>
              </div>
            )}

            <div className="grid gap-3 rounded-(--radius-card) border border-dashed border-line-strong p-4 sm:grid-cols-2">
              <form
                className="flex gap-2"
                onSubmit={(ev) => {
                  ev.preventDefault();
                  if (!addItem) return;
                  run(() => addPackingEntryAction({ tripId, listId: list.id, itemId: addItem, label: null }), () => null);
                  setAddItem("");
                }}
              >
                <Select aria-label="Teil aus dem Kleiderschrank" value={addItem} onChange={(e) => setAddItem(e.target.value)} className="min-w-0 flex-1">
                  <option value="">Teil aus dem Schrank …</option>
                  {ORDER.map((slot) => {
                    const opts = options.filter((o) => o.slot === slot);
                    return opts.length ? (
                      <optgroup key={slot} label={SLOT_LABEL[slot] ?? slot}>
                        {opts.map((o) => <option key={o.id} value={o.id}>{o.brand ? `${o.brand} · ` : ""}{o.name}{o.status !== "available" ? " (nicht verfügbar)" : ""}</option>)}
                      </optgroup>
                    ) : null;
                  })}
                </Select>
                <Button type="submit" size="sm" variant="secondary" disabled={!addItem || pending} aria-label="Teil hinzufügen"><Plus aria-hidden className="h-4 w-4" /></Button>
              </form>
              <form
                className="flex gap-2"
                onSubmit={(ev) => {
                  ev.preventDefault();
                  if (!label.trim()) return;
                  run(() => addPackingEntryAction({ tripId, listId: list.id, itemId: null, label: label.trim() }), () => null);
                  setLabel("");
                }}
              >
                <Input aria-label="Eigener Eintrag" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={200} placeholder="Eigener Eintrag, z. B. Ladekabel" />
                <Button type="submit" size="sm" variant="secondary" disabled={!label.trim() || pending} aria-label="Eintrag hinzufügen"><Plus aria-hidden className="h-4 w-4" /></Button>
              </form>
            </div>
          </div>

          <aside className="h-fit rounded-(--radius-card) border border-line bg-surface p-5">
            <p className="eyebrow mb-3">Empfohlene Mengen</p>
            <ul className="space-y-1.5 text-sm">
              {ORDER.filter((s) => quantities[s]).map((s) => {
                const have = clothing.filter((e) => e.slot === s).length;
                const need = quantities[s]!;
                return (
                  <li key={s} className="flex justify-between">
                    <span className="text-ink-soft">{SLOT_LABEL[s]}</span>
                    <span className={cn("tabular-nums", have < need ? "text-danger" : "text-muted")}>{have} / {need}</span>
                  </li>
                );
              })}
              <li className="flex justify-between"><span className="text-ink-soft">Unterwäsche</span><span className="text-muted tabular-nums">{quantities.underwear}</span></li>
              <li className="flex justify-between"><span className="text-ink-soft">Socken</span><span className="text-muted tabular-nums">{quantities.socks}</span></li>
            </ul>
            <p className="mt-4 text-xs leading-relaxed text-muted">
              Aus Reisedauer, Waschmöglichkeit, Gepäck, Wetter und Anlässen berechnet – bewusst knapp. Die Teile werden so gewählt, dass sie sich möglichst oft kombinieren lassen.
            </p>
          </aside>
        </div>
      )}

      {!list && <p className="text-sm text-muted">Noch keine Packliste. „Packliste erstellen“ wählt passende Teile aus deinem Kleiderschrank – kostenlos, ohne KI.</p>}

      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        pending={pending}
        title="Packliste neu erstellen?"
        description="Die bisherige Liste mit allen Häkchen und eigenen Einträgen wird ersetzt."
        confirmLabel="Neu erstellen"
        onConfirm={generate}
      />
    </section>
  );
}
