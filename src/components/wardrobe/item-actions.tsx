"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Archive, ArchiveRestore, Copy, Heart, Pencil, Trash2 } from "lucide-react";
import { deleteItems, duplicateItem, setFavorite, setItemStatus } from "@/app/(app)/wardrobe/actions";
import type { ItemStatus } from "@/lib/db/types";
import { STATUS_KEYS, STATUSES } from "@/lib/wardrobe/vocabulary";
import { Button, buttonClasses } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export function ItemActions({ id, name, status, isFavorite }: { id: string; name: string; status: ItemStatus; isFavorite: boolean }) {
  const router = useRouter();
  const [fav, setFav] = useState(isFavorite);
  const [current, setCurrent] = useState(status);
  const [confirm, setConfirm] = useState(false);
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
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Select
          aria-label="Verfügbarkeit"
          className="w-56"
          value={current}
          disabled={pending}
          onChange={(e) => {
            const s = e.target.value as ItemStatus;
            setCurrent(s);
            run(() => setItemStatus([id], s));
          }}
        >
          {STATUS_KEYS.map((s) => <option key={s} value={s}>{STATUSES[s]}</option>)}
        </Select>
        <Button
          variant="secondary"
          aria-pressed={fav}
          onClick={() => {
            setFav(!fav);
            run(() => setFavorite(id, !fav));
          }}
          className="h-11"
        >
          <Heart aria-hidden className={cn("h-4 w-4", fav && "fill-ink")} strokeWidth={1.5} />
          {fav ? "Favorit" : "Favorisieren"}
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <Link href={`/wardrobe/${id}/edit`} className={buttonClasses("ghost", "sm")}>
          <Pencil aria-hidden className="h-3.5 w-3.5" strokeWidth={1.5} /> Bearbeiten
        </Link>
        <Button variant="ghost" size="sm" disabled={pending} onClick={() => run(async () => {
          const r = await duplicateItem(id);
          if (r.ok) router.push(`/wardrobe/${r.data.id}/edit`);
          return r;
        })}>
          <Copy aria-hidden className="h-3.5 w-3.5" strokeWidth={1.5} /> Duplizieren
        </Button>
        {current === "archived" ? (
          <Button variant="ghost" size="sm" disabled={pending} onClick={() => { setCurrent("available"); run(() => setItemStatus([id], "available")); }}>
            <ArchiveRestore aria-hidden className="h-3.5 w-3.5" strokeWidth={1.5} /> Wiederherstellen
          </Button>
        ) : (
          <Button variant="ghost" size="sm" disabled={pending} onClick={() => { setCurrent("archived"); run(() => setItemStatus([id], "archived")); }}>
            <Archive aria-hidden className="h-3.5 w-3.5" strokeWidth={1.5} /> Archivieren
          </Button>
        )}
        <Button variant="ghost" size="sm" className="text-danger" onClick={() => setConfirm(true)}>
          <Trash2 aria-hidden className="h-3.5 w-3.5" strokeWidth={1.5} /> Löschen
        </Button>
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        pending={pending}
        title={`„${name}“ löschen?`}
        description="Das Teil und alle Bilder werden endgültig gelöscht und aus allen Outfits entfernt. Alternativ kannst du es archivieren."
        confirmLabel="Endgültig löschen"
        onConfirm={() => run(() => deleteItems([id]), () => router.push("/wardrobe"))}
      />
    </div>
  );
}
