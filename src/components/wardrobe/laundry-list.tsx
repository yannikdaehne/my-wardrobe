"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Check, Shirt } from "lucide-react";
import { setItemStatus } from "@/app/(app)/wardrobe/actions";
import { Button } from "@/components/ui/button";

type Entry = { id: string; name: string; brand: string | null; imageUrl: string | null; status: "laundry" | "dry_cleaning"; lastWorn: string | null };

const GROUPS = { laundry: "In der Wäsche", dry_cleaning: "In der Reinigung" } as const;

export function LaundryList({ items }: { items: Entry[] }) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function makeAvailable(ids: string[]) {
    setError(null);
    start(async () => {
      const r = await setItemStatus(ids, "available");
      if (!r.ok) setError(r.error);
      setSelected(new Set());
      router.refresh();
    });
  }

  const toggle = (id: string) => setSelected((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    return n;
  });

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => makeAvailable(items.map((i) => i.id))} disabled={pending}>
          <Check aria-hidden className="h-4 w-4" /> {items.length === 1 ? "Wieder verfügbar" : `Alle ${items.length} wieder verfügbar`}
        </Button>
        {selected.size > 0 && (
          <Button variant="secondary" onClick={() => makeAvailable([...selected])} disabled={pending}>
            {selected.size} ausgewählte wieder verfügbar
          </Button>
        )}
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      </div>
      {(Object.keys(GROUPS) as Entry["status"][]).map((status) => {
        const group = items.filter((i) => i.status === status);
        if (!group.length) return null;
        return (
          <section key={status}>
            <h2 className="mb-3 font-display text-xl text-ink">{GROUPS[status]} <span className="text-sm text-muted">({group.length})</span></h2>
            <ul className="divide-y divide-line rounded-(--radius-card) border border-line bg-surface">
              {group.map((i) => (
                <li key={i.id} className="flex items-center gap-3 px-4 py-2.5">
                  <input type="checkbox" checked={selected.has(i.id)} onChange={() => toggle(i.id)} aria-label={`${i.name} auswählen`} className="h-4 w-4 accent-(--ink)" />
                  <Link href={`/wardrobe/${i.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="h-12 w-10 shrink-0 overflow-hidden rounded-sm border border-line bg-photo">
                      {i.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={i.imageUrl} alt="" className="h-full w-full object-contain p-0.5" />
                      ) : (
                        <Shirt aria-hidden className="m-auto mt-3.5 h-4 w-4 text-line-strong" strokeWidth={1} />
                      )}
                    </span>
                    <span className="min-w-0 truncate text-sm text-ink">
                      {i.brand ? <span className="text-muted">{i.brand} · </span> : null}
                      {i.name}
                    </span>
                  </Link>
                  <span className="hidden text-xs text-muted sm:block">{i.lastWorn ? `getragen ${new Date(`${i.lastWorn}T12:00:00`).toLocaleDateString("de-DE")}` : ""}</span>
                  <Button size="sm" variant="ghost" onClick={() => makeAvailable([i.id])} disabled={pending}>Verfügbar</Button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
