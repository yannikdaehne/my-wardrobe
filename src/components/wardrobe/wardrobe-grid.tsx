"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Check, Heart, MoreHorizontal, Shirt } from "lucide-react";
import {
  bulkUpdateItems, deleteItems, duplicateItem, loadMoreItems, setFavorite, setItemStatus,
} from "@/app/(app)/wardrobe/actions";
import type { WardrobeCard } from "@/lib/db/wardrobe";
import type { CategoryNode } from "@/lib/db/categories";
import { groupItems } from "@/lib/wardrobe/grouping";
import { SEASON_KEYS, SEASONS, STATUS_KEYS, STATUSES } from "@/lib/wardrobe/vocabulary";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { ChipInput } from "@/components/ui/chip-input";
import { Chip } from "@/components/ui/chip";
import { Label } from "@/components/ui/input";
import { Menu } from "@/components/ui/menu";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export function WardrobeGrid({
  initialItems,
  total,
  query,
  categories,
  tagSuggestions,
  groupByCategory = false,
}: {
  initialItems: WardrobeCard[];
  total: number;
  query: string;
  categories: CategoryNode[];
  tagSuggestions: string[];
  /** Teile nach Kategorie gruppieren, mit Teiler je Kategorie (nur bei Sortierung „Kategorie“) */
  groupByCategory?: boolean;
}) {
  const router = useRouter();
  const [items, setItems] = useState(initialItems);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmDelete, setConfirmDelete] = useState<string[] | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [loadingMore, setLoadingMore] = useState(false);

  // Bei neuen Filtern (neue Server-Daten) den lokalen Zustand zurücksetzen
  const [lastInitial, setLastInitial] = useState(initialItems);
  if (lastInitial !== initialItems) {
    setLastInitial(initialItems);
    setItems(initialItems);
    setSelected(new Set());
  }

  function run(task: () => Promise<{ ok: boolean; error?: string }>, success?: string) {
    setMessage(null);
    startTransition(async () => {
      const res = await task();
      if (!res.ok) setMessage(res.error ?? "Aktion fehlgeschlagen.");
      else if (success) setMessage(success);
      router.refresh();
    });
  }

  function toggle(id: string) {
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  async function more() {
    setLoadingMore(true);
    const res = await loadMoreItems(query, items.length);
    setItems((prev) => [...prev, ...res.items.filter((i) => !prev.some((p) => p.id === i.id))]);
    setLoadingMore(false);
  }

  const ids = [...selected];
  const groups = groupItems(items, groupByCategory ? categories : null);
  const allLoaded = items.length >= total;

  return (
    <>
      <div className="mb-5 flex items-center justify-between gap-4">
        <p className="text-sm text-muted" aria-live="polite">
          {total === 1 ? "1 Teil" : `${total} Teile`}
          {selecting && selected.size > 0 && ` · ${selected.size} ausgewählt`}
        </p>
        <div className="flex items-center gap-2">
          {selecting && (
            <button type="button" className="text-sm text-muted hover:text-ink" onClick={() => setSelected(new Set(items.map((i) => i.id)))}>
              Alle sichtbaren auswählen
            </button>
          )}
          <Button
            variant={selecting ? "primary" : "secondary"}
            size="sm"
            onClick={() => {
              setSelecting((s) => !s);
              setSelected(new Set());
            }}
          >
            {selecting ? "Fertig" : "Auswählen"}
          </Button>
        </div>
      </div>

      {message && (
        <p role="status" className="mb-4 rounded-sm border border-line bg-surface px-4 py-3 text-sm text-ink-soft">
          {message}
        </p>
      )}

      <div className="space-y-14">
        {groups.map((group) => (
          <section key={group.key} aria-label={group.label ?? undefined}>
            {group.label && (
              <div className="mb-6 flex items-baseline gap-4">
                <h2 className="font-display text-2xl leading-none text-ink">{group.label}</h2>
                <span aria-hidden className="h-px flex-1 self-center bg-line" />
                {allLoaded && (
                  <span className="text-xs tracking-wide text-muted">{group.items.length === 1 ? "1 Teil" : `${group.items.length} Teile`}</span>
                )}
              </div>
            )}
            <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
              {group.items.map((item) => {
                const isSel = selected.has(item.id);
                return (
                  <li key={item.id} className="group relative">
                    <Link
                      href={`/wardrobe/${item.id}`}
                      onClick={(e) => {
                        if (selecting) {
                          e.preventDefault();
                          toggle(item.id);
                        }
                      }}
                      aria-pressed={selecting ? isSel : undefined}
                      className="block"
                    >
                      <div className={cn("relative aspect-[4/5] overflow-hidden rounded-(--radius-card) border border-line bg-photo transition-shadow", isSel && "ring-2 ring-ink ring-offset-2 ring-offset-canvas")}>
                        {item.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={item.imageUrl} alt={item.name} loading="lazy" decoding="async" className="h-full w-full object-contain p-2 transition-transform duration-700 ease-(--ease-quiet) group-hover:scale-[1.03]" />
                        ) : (
                          <div className="flex h-full items-center justify-center">
                            <Shirt aria-hidden className="h-8 w-8 text-line-strong" strokeWidth={1} />
                          </div>
                        )}
                        {item.status !== "available" && (
                          <span className="absolute bottom-2 left-2 rounded-full bg-surface/90 px-2 py-0.5 text-[10px] tracking-wide text-ink-soft backdrop-blur">
                            {STATUSES[item.status]}
                          </span>
                        )}
                        {selecting && (
                          <span aria-hidden className={cn("absolute top-2 left-2 flex h-6 w-6 items-center justify-center rounded-full border", isSel ? "border-ink bg-ink text-on-ink" : "border-line-strong bg-surface/90")}>
                            {isSel && <Check className="h-3.5 w-3.5" />}
                          </span>
                        )}
                      </div>
                      <div className="mt-3 space-y-0.5 pr-14">
                        {item.brand && <p className="eyebrow">{item.brand}</p>}
                        <p className="line-clamp-2 text-[14px] leading-snug text-ink" title={item.name}>{item.name}</p>
                      </div>
                    </Link>
                    {!selecting && (
                      <div className="absolute right-0 bottom-0 flex items-center">
                        <button
                          type="button"
                          aria-label={item.is_favorite ? "Aus Favoriten entfernen" : "Als Favorit markieren"}
                          aria-pressed={item.is_favorite}
                          onClick={() => {
                            setItems((prev) => prev.map((p) => (p.id === item.id ? { ...p, is_favorite: !p.is_favorite } : p)));
                            run(() => setFavorite(item.id, !item.is_favorite));
                          }}
                          className="flex h-9 w-9 items-center justify-center rounded-full text-muted hover:text-ink"
                        >
                          <Heart aria-hidden className={cn("h-4 w-4", item.is_favorite && "fill-ink text-ink")} strokeWidth={1.5} />
                        </button>
                        <Menu
                          label={`Aktionen für ${item.name}`}
                          trigger={
                            <span className="flex h-9 w-9 items-center justify-center rounded-full text-muted hover:text-ink">
                              <MoreHorizontal aria-hidden className="h-4 w-4" strokeWidth={1.5} />
                            </span>
                          }
                          items={[
                            ...STATUS_KEYS.filter((s) => s !== "archived").map((s) => ({
                              label: STATUSES[s],
                              checked: item.status === s,
                              onSelect: () => {
                                setItems((prev) => prev.map((p) => (p.id === item.id ? { ...p, status: s } : p)));
                                run(() => setItemStatus([item.id], s));
                              },
                            })),
                            { label: "Bearbeiten", onSelect: () => router.push(`/wardrobe/${item.id}/edit`) },
                            { label: "Duplizieren", onSelect: () => run(() => duplicateItem(item.id), "Kopie angelegt.") },
                            item.status === "archived"
                              ? { label: "Wiederherstellen", onSelect: () => run(() => setItemStatus([item.id], "available"), "Wiederhergestellt.") }
                              : { label: "Archivieren", onSelect: () => run(() => setItemStatus([item.id], "archived"), "Archiviert.") },
                            { label: "Löschen …", danger: true, onSelect: () => setConfirmDelete([item.id]) },
                          ]}
                        />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      {items.length < total && (
        <div className="mt-12 flex justify-center">
          <Button variant="secondary" onClick={more} disabled={loadingMore}>
            {loadingMore ? "Wird geladen …" : `Weitere laden (${total - items.length})`}
          </Button>
        </div>
      )}

      {/* Stapelaktionen */}
      {selecting && selected.size > 0 && (
        <div className="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 flex justify-center px-page lg:bottom-6 lg:left-64">
          <div className="flex flex-wrap items-center gap-2 rounded-full border border-line bg-surface/95 px-3 py-2 shadow-[0_12px_32px_-12px_rgba(0,0,0,0.3)] backdrop-blur">
            <span className="px-2 text-sm text-ink">{selected.size} ausgewählt</span>
            <Button size="sm" variant="secondary" onClick={() => setBulkOpen(true)} disabled={pending}>
              Bearbeiten
            </Button>
            <Button size="sm" variant="secondary" onClick={() => run(() => setItemStatus(ids, "archived"), "Archiviert.")} disabled={pending}>
              Archivieren
            </Button>
            <Button size="sm" variant="danger" onClick={() => setConfirmDelete(ids)} disabled={pending}>
              Löschen
            </Button>
          </div>
        </div>
      )}

      <BulkEditDialog
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        count={selected.size}
        categories={categories}
        tagSuggestions={tagSuggestions}
        onApply={(patch) =>
          run(async () => {
            const r = await bulkUpdateItems(ids, patch);
            if (r.ok) setBulkOpen(false);
            return r;
          }, `${selected.size} Teile aktualisiert.`)
        }
        pending={pending}
      />

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        pending={pending}
        title={confirmDelete && confirmDelete.length > 1 ? `${confirmDelete.length} Teile löschen?` : "Teil löschen?"}
        description="Die Teile und ihre Bilder werden endgültig gelöscht und aus allen Outfits entfernt. Wenn du sie nur nicht mehr siehst, wähle stattdessen „Archivieren“."
        confirmLabel="Endgültig löschen"
        onConfirm={() => {
          const toDelete = confirmDelete ?? [];
          run(async () => {
            const r = await deleteItems(toDelete);
            if (r.ok) {
              setItems((prev) => prev.filter((p) => !toDelete.includes(p.id)));
              setSelected(new Set());
              setConfirmDelete(null);
            }
            return r;
          }, "Gelöscht.");
        }}
      />
    </>
  );
}

type BulkPatch = Parameters<typeof bulkUpdateItems>[1];

function BulkEditDialog({
  open,
  onClose,
  count,
  categories,
  tagSuggestions,
  onApply,
  pending,
}: {
  open: boolean;
  onClose: () => void;
  count: number;
  categories: CategoryNode[];
  tagSuggestions: string[];
  onApply: (patch: BulkPatch) => void;
  pending: boolean;
}) {
  const [category, setCategory] = useState("");
  const [sub, setSub] = useState("");
  const [status, setStatus] = useState("");
  const [seasons, setSeasons] = useState<string[]>([]);
  const [tags, setTags] = useState<string[]>([]);
  const parent = categories.find((c) => c.id === category);

  function apply() {
    const patch: BulkPatch = {};
    if (category) {
      patch.category_id = category;
      patch.subcategory_id = sub || null;
    }
    if (status) patch.status = status as BulkPatch["status"];
    if (seasons.length) patch.addSeasons = seasons as BulkPatch["addSeasons"];
    if (tags.length) patch.addTags = tags;
    onApply(patch);
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      variant="sheet"
      title="Mehrere bearbeiten"
      description={`Änderungen gelten für ${count} ausgewählte Teile. Leere Felder bleiben unverändert.`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Abbrechen
          </Button>
          <Button onClick={apply} disabled={pending || (!category && !status && !seasons.length && !tags.length)}>
            Übernehmen
          </Button>
        </>
      }
    >
      <div className="space-y-6">
        <div>
          <Label htmlFor="bulk-category">Kategorie setzen</Label>
          <Select id="bulk-category" value={category} onChange={(e) => { setCategory(e.target.value); setSub(""); }}>
            <option value="">– unverändert –</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          {parent && parent.children.length > 0 && (
            <Select aria-label="Unterkategorie" className="mt-2" value={sub} onChange={(e) => setSub(e.target.value)}>
              <option value="">– keine Unterkategorie –</option>
              {parent.children.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          )}
        </div>
        <div>
          <Label htmlFor="bulk-status">Verfügbarkeit setzen</Label>
          <Select id="bulk-status" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">– unverändert –</option>
            {STATUS_KEYS.map((s) => <option key={s} value={s}>{STATUSES[s]}</option>)}
          </Select>
        </div>
        <div>
          <p className="mb-2 text-xs font-medium tracking-wide text-ink-soft">Jahreszeiten hinzufügen</p>
          <div className="flex flex-wrap gap-1.5">
            {SEASON_KEYS.map((s) => (
              <Chip key={s} selected={seasons.includes(s)} onClick={() => setSeasons((x) => (x.includes(s) ? x.filter((y) => y !== s) : [...x, s]))}>
                {SEASONS[s]}
              </Chip>
            ))}
          </div>
        </div>
        <div>
          <Label htmlFor="bulk-tags">Tags hinzufügen</Label>
          <ChipInput id="bulk-tags" value={tags} onChange={setTags} suggestions={tagSuggestions} max={10} />
        </div>
      </div>
    </Dialog>
  );
}
