"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Trash2 } from "lucide-react";
import { createCategory, deleteCategory, renameCategory } from "@/app/(app)/wardrobe/categories/actions";
import type { CategoryNode, CategoryRow } from "@/lib/db/categories";
import { SLOTS } from "@/lib/wardrobe/vocabulary";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";

export function CategoryManager({ tree }: { tree: CategoryNode[] }) {
  const [state, action, pending] = useActionState(createCategory, {});
  const [parentId, setParentId] = useState("");

  return (
    <div className="grid gap-12 lg:grid-cols-[1fr_22rem]">
      <ul className="divide-y divide-line rounded-(--radius-card) border border-line bg-surface">
        {tree.map((p) => (
          <li key={p.id} className="px-5 py-4">
            <CategoryLine cat={p} />
            {p.children.length > 0 && (
              <ul className="mt-2 ml-4 space-y-1 border-l border-line pl-4">
                {p.children.map((c) => (
                  <li key={c.id}>
                    <CategoryLine cat={c} small />
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>

      <form action={action} className="h-fit space-y-4 rounded-(--radius-card) border border-line bg-surface p-6 lg:sticky lg:top-8">
        <h2 className="font-display text-2xl">Neue Kategorie</h2>
        <div>
          <Label htmlFor="cat-name">Name</Label>
          <Input id="cat-name" name="name" required maxLength={80} />
        </div>
        <div>
          <Label htmlFor="cat-parent">Einordnen unter</Label>
          <Select id="cat-parent" name="parentId" value={parentId} onChange={(e) => setParentId(e.target.value)}>
            <option value="">– Neue Hauptkategorie –</option>
            {tree.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </div>
        {!parentId && (
          <div>
            <Label htmlFor="cat-slot">Rolle im Outfit</Label>
            <Select id="cat-slot" name="slot" defaultValue="other">
              {Object.entries(SLOTS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </Select>
            <p className="mt-1 text-xs text-muted">Hilft dem Outfit-Generator, Teile richtig zu kombinieren.</p>
          </div>
        )}
        {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
        {state.ok && <p role="status" className="text-sm text-success">Kategorie angelegt.</p>}
        <Button type="submit" disabled={pending} className="w-full">{pending ? "Wird angelegt …" : "Anlegen"}</Button>
      </form>
    </div>
  );
}

function CategoryLine({ cat, small }: { cat: CategoryRow; small?: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(cat.name);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const custom = cat.user_id !== null;

  const run = (fn: () => Promise<{ ok?: boolean; error?: string }>) =>
    start(async () => {
      const r = await fn();
      if (r.error) setError(r.error);
      else {
        setError(null);
        setEditing(false);
        setConfirm(false);
        router.refresh();
      }
    });

  return (
    <div className="flex min-h-9 items-center gap-3">
      {editing ? (
        <form className="flex flex-1 items-center gap-2" onSubmit={(e) => { e.preventDefault(); run(() => renameCategory(cat.id, name)); }}>
          <Input aria-label="Neuer Name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className="h-9" autoFocus />
          <Button size="sm" type="submit" disabled={pending}>Speichern</Button>
          <Button size="sm" variant="ghost" type="button" onClick={() => { setEditing(false); setName(cat.name); }}>Abbrechen</Button>
        </form>
      ) : (
        <>
          <span className={small ? "text-[14px] text-ink-soft" : "text-[15px] font-medium text-ink"}>{cat.name}</span>
          {custom ? <Badge>Eigene</Badge> : null}
          <span className="flex-1" />
          {custom && (
            <>
              <button type="button" aria-label={`${cat.name} umbenennen`} onClick={() => setEditing(true)} className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-sunken hover:text-ink">
                <Pencil aria-hidden className="h-3.5 w-3.5" strokeWidth={1.5} />
              </button>
              <button type="button" aria-label={`${cat.name} löschen`} onClick={() => setConfirm(true)} className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-sunken hover:text-danger">
                <Trash2 aria-hidden className="h-3.5 w-3.5" strokeWidth={1.5} />
              </button>
            </>
          )}
        </>
      )}
      {error && <span role="alert" className="text-xs text-danger">{error}</span>}
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={() => run(() => deleteCategory(cat.id))}
        pending={pending}
        title={`„${cat.name}“ löschen?`}
        description="Die Kategorie und ihre Unterkategorien werden gelöscht. Zugeordnete Kleidungsstücke bleiben erhalten, verlieren aber diese Kategorie."
        confirmLabel="Löschen"
      />
    </div>
  );
}
