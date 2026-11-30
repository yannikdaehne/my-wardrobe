"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CalendarCheck, Copy, Heart, Pencil, Star, ThumbsDown, ThumbsUp, Trash2 } from "lucide-react";
import {
  deleteOutfit, deleteWearEntry, duplicateOutfit, markOutfitWorn, rateOutfit, setOutfitCollectionsAction,
  setOutfitFavorite, submitOutfitFeedback,
} from "@/app/(app)/outfits/actions";
import { Button, buttonClasses } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { FieldError, Input, Label } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

type Item = { itemId: string; name: string; status: string };

function localToday() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

export function OutfitActions({
  id, name, isFavorite, rating, items, collections, collectionIds, wearHistory,
}: {
  id: string;
  name: string;
  isFavorite: boolean;
  rating: number | null;
  items: Item[];
  collections: { id: string; name: string }[];
  collectionIds: string[];
  wearHistory: { id: string; worn_on: string; notes: string | null }[];
}) {
  const router = useRouter();
  const [fav, setFav] = useState(isFavorite);
  const [stars, setStars] = useState(rating);
  const [cols, setCols] = useState(collectionIds);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [wornOpen, setWornOpen] = useState(false);
  const [feedback, setFeedback] = useState<null | "like" | "dislike">(null);
  const [feedbackDone, setFeedbackDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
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
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          aria-pressed={fav}
          onClick={() => {
            setFav(!fav);
            run(() => setOutfitFavorite(id, !fav));
          }}
        >
          <Heart aria-hidden className={cn("h-4 w-4", fav && "fill-ink")} strokeWidth={1.5} />
          {fav ? "Favorit" : "Favorisieren"}
        </Button>
        <Button onClick={() => setWornOpen(true)}>
          <CalendarCheck aria-hidden className="h-4 w-4" strokeWidth={1.5} /> Getragen
        </Button>
        <Link href={`/outfits/${id}/edit`} className={buttonClasses("ghost", "md")}>
          <Pencil aria-hidden className="h-4 w-4" strokeWidth={1.5} /> Bearbeiten
        </Link>
        <Button
          variant="ghost"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await duplicateOutfit(id);
              if (!r.ok) setError(r.error);
              else router.push(`/outfits/${r.data.id}/edit`);
            })
          }
        >
          <Copy aria-hidden className="h-4 w-4" strokeWidth={1.5} /> Duplizieren
        </Button>
        <Button variant="ghost" onClick={() => setConfirmDelete(true)}>
          <Trash2 aria-hidden className="h-4 w-4" strokeWidth={1.5} /> Löschen
        </Button>
      </div>
      <FieldError>{error}</FieldError>

      <section aria-labelledby="rating-h">
        <h2 id="rating-h" className="eyebrow mb-2">Bewertung</h2>
        <div className="flex items-center gap-1" role="radiogroup" aria-label="Bewertung in Sternen">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={stars === n}
              aria-label={`${n} von 5 Sternen`}
              onClick={() => {
                const next = stars === n ? null : n;
                setStars(next);
                run(() => rateOutfit(id, next));
              }}
              className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-sunken"
            >
              <Star aria-hidden className={cn("h-5 w-5", stars != null && n <= stars ? "fill-ink text-ink" : "text-line-strong")} strokeWidth={1.25} />
            </button>
          ))}
        </div>
      </section>

      {collections.length > 0 && (
        <section aria-labelledby="col-h">
          <h2 id="col-h" className="eyebrow mb-2">Sammlungen</h2>
          <div className="flex flex-wrap gap-2">
            {collections.map((c) => (
              <Chip
                key={c.id}
                selected={cols.includes(c.id)}
                disabled={pending}
                onClick={() => {
                  const next = cols.includes(c.id) ? cols.filter((x) => x !== c.id) : [...cols, c.id];
                  setCols(next);
                  run(() => setOutfitCollectionsAction(id, next));
                }}
              >
                {c.name}
              </Chip>
            ))}
          </div>
        </section>
      )}

      <section aria-labelledby="fb-h">
        <h2 id="fb-h" className="eyebrow mb-2">Passt das zu dir?</h2>
        {feedbackDone ? (
          <p className="text-sm text-ink-soft">{feedbackDone}</p>
        ) : (
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={() => setFeedback("like")}>
              <ThumbsUp aria-hidden className="h-4 w-4" strokeWidth={1.5} /> Gefällt mir
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setFeedback("dislike")}>
              <ThumbsDown aria-hidden className="h-4 w-4" strokeWidth={1.5} /> Eher nicht
            </Button>
          </div>
        )}
        <p className="mt-2 text-xs text-muted">Dein Feedback fließt in künftige Vorschläge ein (Stilprofil → gelernte Präferenzen).</p>
      </section>

      {wearHistory.length > 0 && (
        <section aria-labelledby="wear-h">
          <h2 id="wear-h" className="eyebrow mb-2">Getragen</h2>
          <ul className="space-y-1 text-sm text-ink-soft">
            {wearHistory.map((w) => (
              <li key={w.id} className="flex items-center justify-between gap-2">
                <span>
                  {new Date(`${w.worn_on}T12:00:00`).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" })}
                  {w.notes && <span className="text-muted"> · {w.notes}</span>}
                </span>
                <button
                  type="button"
                  className="text-xs text-muted underline-offset-2 hover:text-ink hover:underline"
                  onClick={() => run(() => deleteWearEntry(id, w.id))}
                  disabled={pending}
                >
                  Entfernen
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <WornDialog
        open={wornOpen}
        onClose={() => setWornOpen(false)}
        items={items}
        onSubmit={(input) =>
          new Promise<string | null>((resolve) =>
            start(async () => {
              const r = await markOutfitWorn({ outfitId: id, ...input });
              if (r.ok) {
                setWornOpen(false);
                router.refresh();
              }
              resolve(r.ok ? null : r.error);
            }),
          )
        }
        pending={pending}
      />

      <FeedbackDialog
        reaction={feedback}
        onClose={() => setFeedback(null)}
        pending={pending}
        onSubmit={(comment) =>
          new Promise<string | null>((resolve) =>
            start(async () => {
              const r = await submitOutfitFeedback({ outfitId: id, itemIds: items.map((i) => i.itemId), reaction: feedback, comment });
              if (r.ok) {
                setFeedbackDone("Danke – dein Feedback wurde gespeichert.");
                setFeedback(null);
              }
              resolve(r.ok ? null : r.error);
            }),
          )
        }
      />

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        pending={pending}
        title={`„${name}“ löschen?`}
        description="Das Outfit wird dauerhaft gelöscht. Deine Kleidungsstücke bleiben erhalten."
        confirmLabel="Endgültig löschen"
        onConfirm={() =>
          start(async () => {
            const r = await deleteOutfit(id);
            if (!r.ok) {
              setError(r.error);
              setConfirmDelete(false);
              return;
            }
            router.push("/outfits");
            router.refresh();
          })
        }
      />
    </div>
  );
}

function WornDialog({
  open, onClose, items, onSubmit, pending,
}: {
  open: boolean;
  onClose: () => void;
  items: Item[];
  onSubmit: (v: { wornOn: string; itemIds: string[]; laundryItemIds: string[]; notes: string | null }) => Promise<string | null>;
  pending: boolean;
}) {
  const [date, setDate] = useState(localToday);
  const [worn, setWorn] = useState(() => items.map((i) => i.itemId));
  const [laundry, setLaundry] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const toggle = (list: string[], set: (v: string[]) => void, id: string) => set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      variant="sheet"
      title="Als getragen markieren"
      description="Tragezähler und „zuletzt getragen“ werden automatisch aktualisiert."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Abbrechen</Button>
          <Button
            disabled={pending || worn.length === 0}
            onClick={async () => setError(await onSubmit({ wornOn: date, itemIds: worn, laundryItemIds: laundry.filter((l) => worn.includes(l)), notes: notes || null }))}
          >
            {pending ? "Wird gespeichert …" : "Speichern"}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div>
          <Label htmlFor="worn-date">Datum</Label>
          <Input id="worn-date" type="date" value={date} max={localToday()} onChange={(e) => setDate(e.target.value)} />
        </div>
        <fieldset>
          <legend className="mb-2 text-xs font-medium tracking-wide text-ink-soft">Getragene Teile · danach in die Wäsche?</legend>
          <ul className="divide-y divide-line rounded-sm border border-line">
            {items.map((i) => (
              <li key={i.itemId} className="flex items-center gap-3 px-3 py-2 text-sm">
                <label className="flex min-w-0 flex-1 items-center gap-2">
                  <input type="checkbox" checked={worn.includes(i.itemId)} onChange={() => toggle(worn, setWorn, i.itemId)} className="h-4 w-4 accent-current" />
                  <span className="truncate">{i.name}</span>
                </label>
                <label className={cn("flex items-center gap-1.5 text-xs text-ink-soft", !worn.includes(i.itemId) && "opacity-40")}>
                  <input
                    type="checkbox"
                    disabled={!worn.includes(i.itemId)}
                    checked={laundry.includes(i.itemId)}
                    onChange={() => toggle(laundry, setLaundry, i.itemId)}
                    className="h-4 w-4 accent-current"
                  />
                  Wäsche
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
        <div>
          <Label htmlFor="worn-notes">Notiz (optional)</Label>
          <Input id="worn-notes" value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)} placeholder="z. B. Abendessen bei Freunden" />
        </div>
        <FieldError>{error}</FieldError>
      </div>
    </Dialog>
  );
}

function FeedbackDialog({
  reaction, onClose, onSubmit, pending,
}: {
  reaction: null | "like" | "dislike";
  onClose: () => void;
  onSubmit: (comment: string | null) => Promise<string | null>;
  pending: boolean;
}) {
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <Dialog
      open={reaction !== null}
      onClose={onClose}
      title={reaction === "like" ? "Was gefällt dir daran?" : "Was passt nicht?"}
      description="Optional – je konkreter, desto besser lernen die Vorschläge (z. B. „Farben zu ähnlich“, „zu formell fürs Büro“)."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Abbrechen</Button>
          <Button disabled={pending} onClick={async () => setError(await onSubmit(comment.trim() || null))}>
            {pending ? "Wird gespeichert …" : "Feedback senden"}
          </Button>
        </>
      }
    >
      <Label htmlFor="fb-comment">Kommentar</Label>
      <Textarea id="fb-comment" rows={3} maxLength={2000} value={comment} onChange={(e) => setComment(e.target.value)} />
      <FieldError>{error}</FieldError>
    </Dialog>
  );
}
