"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MoreHorizontal, Plus } from "lucide-react";
import { createCollection, deleteCollection, renameCollection } from "@/app/(app)/outfits/actions";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { FieldError, Input, Label } from "@/components/ui/input";
import { Menu } from "@/components/ui/menu";
import { cn } from "@/lib/utils";

type Collection = { id: string; name: string; count: number };

const pill = (active: boolean) =>
  cn(
    "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] transition-colors",
    active ? "border-ink bg-ink text-on-ink" : "border-line bg-surface text-ink-soft hover:border-line-strong hover:text-ink",
  );

/** Filter nach Sammlung/Favoriten sowie Sammlungen anlegen, umbenennen und löschen. */
export function CollectionBar({ collections, active, favorites }: { collections: Collection[]; active: string | null; favorites: boolean }) {
  const router = useRouter();
  const [dialog, setDialog] = useState<null | { mode: "create" } | { mode: "rename"; c: Collection }>(null);
  const [toDelete, setToDelete] = useState<Collection | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const current = collections.find((c) => c.id === active) ?? null;

  function submit() {
    setError(null);
    start(async () => {
      const r = dialog?.mode === "rename" ? await renameCollection(dialog.c.id, name) : await createCollection(name);
      if (!r.ok) {
        setError(r.error);
        return;
      }
      setDialog(null);
      router.refresh();
    });
  }

  return (
    <div className="mb-8 flex items-center gap-2">
      <nav aria-label="Sammlungen" className="-mx-1 flex min-w-0 flex-1 gap-2 overflow-x-auto px-1 pb-1">
        <Link href="/outfits" className={pill(!active && !favorites)} aria-current={!active && !favorites ? "page" : undefined}>Alle</Link>
        <Link href="/outfits?favorite=1" className={pill(favorites)} aria-current={favorites ? "page" : undefined}>Favoriten</Link>
        {collections.map((c) => (
          <Link key={c.id} href={`/outfits?collection=${c.id}`} className={pill(active === c.id)} aria-current={active === c.id ? "page" : undefined}>
            {c.name}
            <span className="text-[11px] opacity-60">{c.count}</span>
          </Link>
        ))}
      </nav>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => {
          setName("");
          setError(null);
          setDialog({ mode: "create" });
        }}
        aria-label="Neue Sammlung"
      >
        <Plus aria-hidden className="h-4 w-4" strokeWidth={1.5} />
        <span className="hidden sm:inline">Sammlung</span>
      </Button>
      {current && (
        <Menu
          label={`Sammlung „${current.name}“`}
          trigger={
            <span className="flex h-8 w-8 items-center justify-center rounded-full text-ink-soft hover:bg-sunken hover:text-ink">
              <MoreHorizontal aria-hidden className="h-4 w-4" strokeWidth={1.5} />
            </span>
          }
          items={[
            {
              label: "Umbenennen",
              onSelect: () => {
                setName(current.name);
                setError(null);
                setDialog({ mode: "rename", c: current });
              },
            },
            { label: "Löschen", danger: true, onSelect: () => setToDelete(current) },
          ]}
        />
      )}

      <Dialog
        open={dialog !== null}
        onClose={() => setDialog(null)}
        title={dialog?.mode === "rename" ? "Sammlung umbenennen" : "Neue Sammlung"}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialog(null)}>Abbrechen</Button>
            <Button onClick={submit} disabled={pending || !name.trim()}>{pending ? "Bitte warten …" : "Speichern"}</Button>
          </>
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <Label htmlFor="collection-name">Name</Label>
          <Input id="collection-name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} autoFocus />
          <FieldError>{error}</FieldError>
        </form>
      </Dialog>

      <ConfirmDialog
        open={toDelete !== null}
        onClose={() => setToDelete(null)}
        pending={pending}
        title={`„${toDelete?.name}“ löschen?`}
        description="Die Sammlung wird gelöscht. Die enthaltenen Outfits bleiben erhalten."
        confirmLabel="Sammlung löschen"
        onConfirm={() =>
          start(async () => {
            if (!toDelete) return;
            const r = await deleteCollection(toDelete.id);
            setToDelete(null);
            if (r.ok) router.push("/outfits");
            router.refresh();
          })
        }
      />
    </div>
  );
}
