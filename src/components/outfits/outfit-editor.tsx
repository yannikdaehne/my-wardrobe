"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Plus, Search, X } from "lucide-react";
import { saveOutfit } from "@/app/(app)/outfits/actions";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { ChipInput } from "@/components/ui/chip-input";
import { ConfirmDialog } from "@/components/ui/dialog";
import { FieldError, Input, Label } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { checkOutfit, type Slot, SLOT_ORDER } from "@/lib/outfits/slots";
import { FORMALITY, OCCASION_SUGGESTIONS, SEASONS, SLOTS, STYLES } from "@/lib/wardrobe/vocabulary";
import { cn } from "@/lib/utils";
import { OutfitCollage } from "./outfit-collage";

export type EditorItem = {
  id: string;
  name: string;
  brand: string | null;
  slot: Slot;
  categoryLabel: string | null;
  primary_color: string | null;
  status: string;
  imageUrl: string | null;
};

export type EditorInitial = {
  id?: string;
  name: string;
  items: { itemId: string; slot: Slot }[];
  occasions: string[];
  seasons: string[];
  styles: string[];
  formality: number | null;
  notes: string | null;
  collectionIds: string[];
};

const FILTERS: { key: string; label: string; slots: Slot[] }[] = [
  { key: "all", label: "Alle", slots: [] },
  { key: "upper", label: "Oberteile", slots: ["top", "mid_layer"] },
  { key: "bottom", label: "Hosen", slots: ["bottom", "one_piece"] },
  { key: "outer", label: "Jacken", slots: ["outerwear"] },
  { key: "shoes", label: "Schuhe", slots: ["shoes"] },
  { key: "acc", label: "Accessoires", slots: ["belt", "watch", "bag", "accessory", "socks", "other", "underwear"] },
];

const DRAG_TYPE = "application/x-wardrobe-item";

/**
 * Manueller Outfit-Editor: Teile per Antippen oder Drag & Drop hinzufügen,
 * Bereich (Slot) je Teil anpassen, Collage live ansehen. Speichern prüft
 * Vollständigkeit; Unvollständiges nur nach ausdrücklicher Bestätigung.
 */
export function OutfitEditor({
  items,
  collections,
  initial,
}: {
  items: EditorItem[];
  collections: { id: string; name: string }[];
  initial: EditorInitial;
}) {
  const router = useRouter();
  const [name, setName] = useState(initial.name);
  const [selected, setSelected] = useState(initial.items);
  const [occasions, setOccasions] = useState(initial.occasions);
  const [seasons, setSeasons] = useState(initial.seasons);
  const [styles, setStyles] = useState(initial.styles);
  const [formality, setFormality] = useState<number | null>(initial.formality);
  const [notes, setNotes] = useState(initial.notes ?? "");
  const [collectionIds, setCollectionIds] = useState(initial.collectionIds);
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [confirmIncomplete, setConfirmIncomplete] = useState(false);
  const [dropActive, setDropActive] = useState(false);
  const [pending, start] = useTransition();

  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const selectedIds = new Set(selected.map((s) => s.itemId));
  const check = checkOutfit(selected);

  const visible = useMemo(() => {
    const f = FILTERS.find((x) => x.key === filter)!;
    const q = query.trim().toLowerCase();
    return items.filter(
      (i) =>
        (f.slots.length === 0 || f.slots.includes(i.slot)) &&
        (!q || [i.name, i.brand, i.primary_color, i.categoryLabel].some((v) => v?.toLowerCase().includes(q))),
    );
  }, [items, filter, query]);

  function toggle(id: string) {
    setSelected((cur) => {
      if (cur.some((s) => s.itemId === id)) return cur.filter((s) => s.itemId !== id);
      const it = byId.get(id);
      return it ? [...cur, { itemId: id, slot: it.slot }] : cur;
    });
  }

  function add(id: string) {
    if (!selectedIds.has(id)) toggle(id);
  }

  const toggleIn = (list: string[], set: (v: string[]) => void, v: string) =>
    set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  function save(allowIncomplete: boolean) {
    setError(null);
    if (!name.trim()) {
      setNameError("Bitte einen Namen angeben.");
      return;
    }
    setNameError(null);
    if (!check.complete && !allowIncomplete && selected.length > 0) {
      setConfirmIncomplete(true);
      return;
    }
    start(async () => {
      const r = await saveOutfit({
        id: initial.id,
        name,
        items: selected,
        occasions,
        seasons: seasons as never,
        styles: styles as never,
        formality,
        notes,
        collectionIds,
        allowIncomplete,
      });
      setConfirmIncomplete(false);
      if (!r.ok) {
        setError(r.error);
        return;
      }
      router.push(`/outfits/${r.data.id}`);
      router.refresh();
    });
  }

  const pieces = selected.map((s, position) => {
    const it = byId.get(s.itemId);
    return {
      itemId: s.itemId,
      slot: s.slot,
      position,
      name: it?.name ?? "Unbekanntes Teil",
      imageUrl: it?.imageUrl ?? null,
      unavailable: it ? it.status !== "available" : true,
    };
  });

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] xl:gap-x-10">
      {/* Linke Spalte: Collage und Angaben */}
      <section aria-label="Outfit-Vorschau" className="order-1 w-full max-w-lg xl:max-w-none xl:order-none xl:col-start-1 xl:row-start-1">
        <div
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes(DRAG_TYPE)) {
              e.preventDefault();
              setDropActive(true);
            }
          }}
          onDragLeave={() => setDropActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDropActive(false);
            const id = e.dataTransfer.getData(DRAG_TYPE);
            if (id) add(id);
          }}
          className={cn("rounded-(--radius-card) transition-shadow", dropActive && "ring-2 ring-ink ring-offset-2 ring-offset-canvas")}
        >
          <OutfitCollage pieces={pieces} />
          <p className="mt-2 text-xs text-muted"><span className="xl:hidden">Teile unten antippen.</span><span className="hidden xl:inline">Teile rechts antippen oder hierher ziehen.</span></p>
        </div>
      </section>

      <section aria-label="Outfit-Angaben" className="order-3 space-y-6 xl:order-none xl:col-start-1 xl:row-start-2">

        <div aria-live="polite" className="text-sm">
          {selected.length === 0 ? null : check.complete ? (
            <p className="flex items-center gap-2 text-success">
              <Check aria-hidden className="h-4 w-4" strokeWidth={1.5} /> Vollständiges Outfit
            </p>
          ) : (
            <ul className="space-y-1 text-ink-soft">
              {check.problems.map((p) => (
                <li key={p}>· {p}</li>
              ))}
            </ul>
          )}
        </div>

        {selected.length > 0 && (
          <ul className="divide-y divide-line rounded-(--radius-card) border border-line bg-surface">
            {[...pieces].sort((a, b) => SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot)).map((p) => (
              <li key={p.itemId} className="flex items-center gap-3 px-3 py-2">
                <div className="h-12 w-10 shrink-0 overflow-hidden rounded-sm bg-photo">
                  {p.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.imageUrl} alt="" className="h-full w-full object-contain" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-ink">{p.name}</p>
                  {p.unavailable && <p className="text-xs text-muted">derzeit nicht verfügbar</p>}
                </div>
                <label className="sr-only" htmlFor={`slot-${p.itemId}`}>Bereich für {p.name}</label>
                <select
                  id={`slot-${p.itemId}`}
                  value={p.slot}
                  onChange={(e) => setSelected((cur) => cur.map((s) => (s.itemId === p.itemId ? { ...s, slot: e.target.value as Slot } : s)))}
                  className="h-8 w-32 shrink-0 rounded-sm border border-line bg-surface px-2 text-xs text-ink-soft"
                >
                  {SLOT_ORDER.map((s) => (
                    <option key={s} value={s}>{SLOTS[s]}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => toggle(p.itemId)}
                  aria-label={`${p.name} entfernen`}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-sunken hover:text-ink"
                >
                  <X aria-hidden className="h-4 w-4" strokeWidth={1.5} />
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="space-y-5">
          <div>
            <Label htmlFor="outfit-name">Name</Label>
            <Input id="outfit-name" value={name} maxLength={200} aria-invalid={Boolean(nameError)} onChange={(e) => setName(e.target.value)} placeholder="z. B. Büro – Navy & Grau" />
            <FieldError>{nameError}</FieldError>
          </div>
          {collections.length > 0 && (
            <fieldset>
              <legend className="mb-2 text-xs font-medium tracking-wide text-ink-soft">Sammlungen</legend>
              <div className="flex flex-wrap gap-2">
                {collections.map((c) => (
                  <Chip key={c.id} selected={collectionIds.includes(c.id)} onClick={() => toggleIn(collectionIds, setCollectionIds, c.id)}>
                    {c.name}
                  </Chip>
                ))}
              </div>
            </fieldset>
          )}
          <div>
            <Label htmlFor="outfit-occasions">Anlässe</Label>
            <ChipInput id="outfit-occasions" value={occasions} onChange={setOccasions} suggestions={OCCASION_SUGGESTIONS} max={10} placeholder="z. B. Büro, Restaurant" />
          </div>
          <fieldset>
            <legend className="mb-2 text-xs font-medium tracking-wide text-ink-soft">Jahreszeiten</legend>
            <div className="flex flex-wrap gap-2">
              {Object.entries(SEASONS).map(([k, l]) => (
                <Chip key={k} selected={seasons.includes(k)} onClick={() => toggleIn(seasons, setSeasons, k)}>{l}</Chip>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-2 text-xs font-medium tracking-wide text-ink-soft">Stil</legend>
            <div className="flex flex-wrap gap-2">
              {Object.entries(STYLES).map(([k, l]) => (
                <Chip key={k} selected={styles.includes(k)} onClick={() => toggleIn(styles, setStyles, k)}>{l}</Chip>
              ))}
            </div>
          </fieldset>
          <div>
            <Label htmlFor="outfit-formality">Formalität</Label>
            <Select id="outfit-formality" value={formality ?? ""} onChange={(e) => setFormality(e.target.value ? Number(e.target.value) : null)}>
              <option value="">– Keine Angabe –</option>
              {Object.entries(FORMALITY).map(([k, l]) => (
                <option key={k} value={k}>{k} · {l}</option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="outfit-notes">Notizen</Label>
            <Textarea id="outfit-notes" value={notes} maxLength={4000} rows={3} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </div>

        <FieldError>{error}</FieldError>
        <div className="flex gap-2">
          <Button onClick={() => save(false)} disabled={pending || selected.length === 0}>
            {pending ? "Wird gespeichert …" : initial.id ? "Änderungen speichern" : "Outfit speichern"}
          </Button>
          <Button variant="ghost" onClick={() => router.back()} disabled={pending}>Abbrechen</Button>
        </div>
      </section>

      {/* Rechte Spalte: Auswahl aus dem Kleiderschrank */}
      <section aria-label="Teile auswählen" className="order-2 xl:order-none xl:sticky xl:top-6 xl:col-start-2 xl:row-span-2 xl:row-start-1 xl:self-start">
        <div className="relative mb-3">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" strokeWidth={1.5} />
          <Input aria-label="Teile durchsuchen" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, Marke, Farbe …" className="pl-9" />
        </div>
        <div className="mb-4 flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <Chip key={f.key} selected={filter === f.key} onClick={() => setFilter(f.key)}>{f.label}</Chip>
          ))}
        </div>
        {items.length === 0 ? (
          <p className="text-sm text-muted">Dein Kleiderschrank ist noch leer. Füge zuerst Teile hinzu.</p>
        ) : visible.length === 0 ? (
          <p className="text-sm text-muted">Keine passenden Teile.</p>
        ) : (
          <ul className="grid max-h-[70vh] grid-cols-3 gap-2 overflow-y-auto pr-1 sm:grid-cols-4">
            {visible.map((i) => {
              const on = selectedIds.has(i.id);
              return (
                <li key={i.id}>
                  <button
                    type="button"
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData(DRAG_TYPE, i.id)}
                    onClick={() => toggle(i.id)}
                    aria-pressed={on}
                    aria-label={`${i.name}${i.brand ? `, ${i.brand}` : ""} – ${on ? "entfernen" : "hinzufügen"}`}
                    className={cn(
                      "group relative block w-full overflow-hidden rounded-sm border bg-photo text-left transition-colors",
                      on ? "border-ink" : "border-transparent hover:border-line-strong",
                    )}
                  >
                    <div className="aspect-[4/5]">
                      {i.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={i.imageUrl} alt="" loading="lazy" className="h-full w-full object-contain p-1" />
                      ) : (
                        <span className="flex h-full items-center justify-center p-2 text-center text-[11px] text-muted">{i.name}</span>
                      )}
                    </div>
                    <span
                      aria-hidden
                      className={cn(
                        "absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full",
                        on ? "bg-ink text-on-ink" : "bg-surface/90 text-ink opacity-0 group-hover:opacity-100",
                      )}
                    >
                      {on ? <Check className="h-3.5 w-3.5" strokeWidth={2} /> : <Plus className="h-3.5 w-3.5" strokeWidth={2} />}
                    </span>
                    {i.status !== "available" && (
                      <span className="absolute bottom-1.5 left-1.5 rounded-full bg-surface/90 px-1.5 text-[10px] text-ink-soft">nicht verfügbar</span>
                    )}
                  </button>
                  <p className="mt-1 truncate text-[11px] text-ink-soft">{i.name}</p>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <ConfirmDialog
        open={confirmIncomplete}
        onClose={() => setConfirmIncomplete(false)}
        onConfirm={() => save(true)}
        pending={pending}
        danger={false}
        title="Outfit ist unvollständig"
        description={`${check.problems.join(" ")} Trotzdem speichern?`}
        confirmLabel="Trotzdem speichern"
      />
    </div>
  );
}
