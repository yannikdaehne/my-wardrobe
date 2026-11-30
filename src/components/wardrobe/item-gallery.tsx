"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { ImagePlus, Scissors, Shirt, Star, Trash2, Undo2 } from "lucide-react";
import { addStagedImages, deleteImage, setPrimaryImage } from "@/app/(app)/wardrobe/actions";
import type { ItemImage } from "@/lib/db/wardrobe";
import { importImage } from "@/lib/wardrobe/client-api";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export function ItemGallery({ itemId, name, images }: { itemId: string; name: string; images: ItemImage[] }) {
  const router = useRouter();
  const [activeId, setActiveId] = useState<string | null>(images[0]?.id ?? null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const active = images.find((i) => i.id === activeId) ?? images[0];

  async function addFiles(files: FileList | null) {
    if (!files?.length) return;
    setError(null);
    setBusy(`Lade ${files.length} Bild${files.length > 1 ? "er" : ""} hoch …`);
    try {
      const ids: string[] = [];
      for (const f of [...files].slice(0, 8)) {
        const r = await importImage(f, false);
        ids.push(...r.staged.map((s) => s.stagingId));
      }
      const res = await addStagedImages(itemId, ids);
      if (!res.ok) setError(res.error);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
      if (input.current) input.current.value = "";
    }
  }

  async function removeBackground() {
    if (!active?.originalUrl) return;
    setError(null);
    setBusy("Hintergrund wird im Browser entfernt … (beim ersten Mal wird das Modell geladen)");
    try {
      const { removeBackground } = await import("@imgly/background-removal");
      const src = await fetch(active.displayUrl ?? active.originalUrl).then((r) => r.blob());
      const result = await removeBackground(src, { model: "isnet_fp16", output: { format: "image/png" } });
      const fd = new FormData();
      fd.append("file", result, "freigestellt.png");
      const res = await fetch(`/api/items/${itemId}/images/${active.id}/no-background`, { method: "POST", body: fd });
      if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Speichern fehlgeschlagen.");
      router.refresh();
    } catch (e) {
      setError(`Freistellen nicht möglich: ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  }

  async function restoreOriginal() {
    if (!active) return;
    setBusy("Originalansicht wird wiederhergestellt …");
    const res = await fetch(`/api/items/${itemId}/images/${active.id}/no-background`, { method: "DELETE" });
    if (!res.ok) setError("Wiederherstellen fehlgeschlagen.");
    setBusy(null);
    router.refresh();
  }

  return (
    <div>
      <div className="relative aspect-[4/5] overflow-hidden rounded-(--radius-card) border border-line bg-photo">
        {active?.displayUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={active.displayUrl} alt={name} className="h-full w-full object-contain" />
        ) : (
          <div className="flex h-full items-center justify-center">
            <Shirt aria-hidden className="h-12 w-12 text-line-strong" strokeWidth={0.75} />
          </div>
        )}
      </div>

      {images.length > 1 && (
        <ul className="mt-3 flex gap-2 overflow-x-auto scrollbar-none" aria-label="Bilder">
          {images.map((img) => (
            <li key={img.id}>
              <button
                type="button"
                onClick={() => setActiveId(img.id)}
                aria-label={img.isPrimary ? "Hauptbild" : "Bild anzeigen"}
                aria-current={img.id === active?.id}
                className={cn("relative block h-20 w-16 overflow-hidden rounded-sm border border-line bg-photo", img.id === active?.id && "ring-2 ring-ink ring-offset-2 ring-offset-canvas")}
              >
                {img.thumbnailUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={img.thumbnailUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
                )}
                {img.isPrimary && <Star aria-hidden className="absolute top-1 right-1 h-3 w-3 fill-ink text-ink" />}
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 flex flex-wrap gap-1">
        <input ref={input} type="file" accept="image/*,.heic,.heif" multiple hidden onChange={(e) => addFiles(e.target.files)} />
        <Button variant="ghost" size="sm" disabled={Boolean(busy)} onClick={() => input.current?.click()}>
          <ImagePlus aria-hidden className="h-3.5 w-3.5" strokeWidth={1.5} /> Bilder hinzufügen
        </Button>
        {active && (
          <>
            {active.noBackgroundUrl ? (
              <Button variant="ghost" size="sm" disabled={Boolean(busy)} onClick={restoreOriginal}>
                <Undo2 aria-hidden className="h-3.5 w-3.5" strokeWidth={1.5} /> Originalhintergrund
              </Button>
            ) : (
              <Button variant="ghost" size="sm" disabled={Boolean(busy)} onClick={removeBackground} title="Läuft lokal im Browser; das Originalbild bleibt erhalten">
                <Scissors aria-hidden className="h-3.5 w-3.5" strokeWidth={1.5} /> Hintergrund entfernen
              </Button>
            )}
            {!active.isPrimary && (
              <Button variant="ghost" size="sm" disabled={pending || Boolean(busy)} onClick={() => start(async () => { await setPrimaryImage(itemId, active.id); router.refresh(); })}>
                <Star aria-hidden className="h-3.5 w-3.5" strokeWidth={1.5} /> Als Hauptbild
              </Button>
            )}
            <Button variant="ghost" size="sm" className="text-danger" disabled={Boolean(busy)} onClick={() => setConfirmDelete(true)}>
              <Trash2 aria-hidden className="h-3.5 w-3.5" strokeWidth={1.5} /> Bild löschen
            </Button>
          </>
        )}
      </div>
      {busy && <p role="status" className="mt-2 text-sm text-muted">{busy}</p>}
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        pending={pending}
        title="Bild löschen?"
        description="Das Bild wird mit allen Varianten (auch einer freigestellten Version) endgültig gelöscht."
        confirmLabel="Löschen"
        onConfirm={() =>
          start(async () => {
            if (!active) return;
            const r = await deleteImage(itemId, active.id);
            if (!r.ok) setError(r.error);
            setConfirmDelete(false);
            setActiveId(null);
            router.refresh();
          })
        }
      />
    </div>
  );
}
