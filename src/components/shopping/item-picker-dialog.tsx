"use client";

import { useMemo, useState } from "react";
import { Check, Search, Shirt } from "lucide-react";
import type { ShoppingPiece } from "@/lib/db/shopping-view";
import { SLOT_ORDER, type Slot } from "@/lib/outfits/slots";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** Mehrzahl-Bezeichnungen für die Filter im Auswahlfenster. */
const SLOT_FILTER: Partial<Record<Slot, string>> = {
  top: "Oberteile",
  mid_layer: "Pullover & Strick",
  bottom: "Hosen",
  outerwear: "Jacken & Mäntel",
  one_piece: "Anzüge & Kleider",
  shoes: "Schuhe",
  belt: "Gürtel",
  accessory: "Accessoires",
  bag: "Taschen",
  watch: "Uhren",
  other: "Sonstiges",
};

/**
 * Auswahlfenster wie der Kleiderschrank: Bilderraster mit Suche und Bereichsfilter,
 * Mehrfachauswahl bis `max`. Übernommen wird erst mit „Übernehmen“.
 */
export function ItemPickerDialog({
  open, onClose, pieces, selected, max, onApply,
}: {
  open: boolean;
  onClose: () => void;
  pieces: ShoppingPiece[];
  selected: string[];
  max: number;
  onApply: (ids: string[]) => void;
}) {
  const [draft, setDraft] = useState<string[]>(selected);
  const [query, setQuery] = useState("");
  const [slot, setSlot] = useState<Slot | null>(null);
  const [wasOpen, setWasOpen] = useState(open);

  // Beim Öffnen die aktuelle Auswahl übernehmen (ohne Effekt: Zustand während des Renderns angleichen)
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setDraft(selected);
      setQuery("");
      setSlot(null);
    }
  }

  const slots = useMemo(() => SLOT_ORDER.filter((s) => SLOT_FILTER[s] && pieces.some((p) => p.slot === s)), [pieces]);
  const q = query.trim().toLowerCase();
  const visible = pieces
    .filter((p) => !slot || p.slot === slot)
    .filter((p) => !q || [p.name, p.brand, p.categoryLabel, p.primary_color].some((v) => v?.toLowerCase().includes(q)))
    .sort((a, b) => SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot));
  const full = draft.length >= max;

  function toggle(id: string) {
    setDraft((d) => (d.includes(id) ? d.filter((x) => x !== id) : d.length >= max ? d : [...d, id]));
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="xl"
      title="Kleidungsstücke auswählen"
      description={`Wähle bis zu ${max} Teile, die du tragen möchtest – das Outfit wird um sie herum zusammengestellt.`}
      footer={
        <div className="flex w-full items-center justify-between gap-3">
          <p className="text-sm text-muted">
            {draft.length} von {max} gewählt{full ? " – Maximum erreicht" : ""}
          </p>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>Abbrechen</Button>
            <Button
              onClick={() => {
                onApply(draft);
                onClose();
              }}
            >
              Übernehmen
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-3">
        <div className="relative">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" strokeWidth={1.5} />
          <Input aria-label="Im Kleiderschrank suchen" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Suchen nach Name, Marke, Farbe …" className="pl-9" />
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Bereich">
          <Chip selected={slot === null} onClick={() => setSlot(null)}>Alle</Chip>
          {slots.map((s) => (
            <Chip key={s} selected={slot === s} onClick={() => setSlot(s)}>{SLOT_FILTER[s]}</Chip>
          ))}
        </div>
      </div>

      {visible.length === 0 ? (
        <p className="mt-8 text-center text-sm text-muted">Keine passenden Teile.</p>
      ) : (
        <ul className="mt-4 grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {visible.map((p) => {
            const on = draft.includes(p.id);
            const disabled = !on && full;
            return (
              <li key={p.id}>
                <button
                  type="button"
                  aria-pressed={on}
                  disabled={disabled}
                  onClick={() => toggle(p.id)}
                  className={cn("group block w-full text-left disabled:cursor-not-allowed disabled:opacity-40")}
                >
                  <div className={cn("relative aspect-[4/5] overflow-hidden rounded-(--radius-card) border bg-photo transition-colors", on ? "border-ink ring-1 ring-ink" : "border-line group-hover:border-line-strong")}>
                    {p.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.imageUrl} alt="" loading="lazy" decoding="async" className="h-full w-full object-contain p-2" />
                    ) : (
                      <div className="flex h-full items-center justify-center">
                        <Shirt aria-hidden className="h-7 w-7 text-line-strong" strokeWidth={1} />
                      </div>
                    )}
                    {on && (
                      <span className="absolute top-2 right-2 flex h-6 w-6 items-center justify-center rounded-full bg-ink text-on-ink">
                        <Check aria-hidden className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </div>
                  <div className="mt-2 space-y-0.5">
                    {p.brand && <p className="eyebrow truncate">{p.brand}</p>}
                    <p className="line-clamp-2 text-[13px] leading-snug text-ink">{p.name}</p>
                    {p.primary_color && <p className="text-xs text-muted">{p.primary_color}</p>}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Dialog>
  );
}
