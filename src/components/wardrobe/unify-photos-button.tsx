"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ImageIcon } from "lucide-react";
import { listItemsNeedingPhoto, unifyItemPhotos } from "@/app/(app)/wardrobe/actions";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FieldError } from "@/components/ui/input";

type Row = { id: string; name: string; status?: string; message?: string };

const LABEL: Record<string, string> = {
  existing: "Shopfoto auf Weiß übernommen",
  generated: "Produktfoto per KI erzeugt",
  already: "bereits einheitlich",
  skipped: "übersprungen",
};

/** Vereinheitlicht die Hauptbilder vorhandener Teile (einzeln, weißer Hintergrund) – in Etappen mit Fortschritt. */
export function UnifyPhotosButton({ costPerImage, imageAiAvailable }: { costPerImage: number; imageAiAvailable: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(0);
  const [error, setError] = useState<string | null>(null);

  async function openDialog() {
    setOpen(true);
    setError(null);
    setDone(0);
    setRows(null);
    setRows(await listItemsNeedingPhoto());
  }

  async function run() {
    if (!rows?.length) return;
    setRunning(true);
    setError(null);
    for (let i = 0; i < rows.length; i += 3) {
      const batch = rows.slice(i, i + 3);
      const r = await unifyItemPhotos(batch.map((b) => b.id));
      if (!r.ok) {
        setError(r.error);
        break;
      }
      setRows((cur) => cur?.map((row) => {
        const hit = r.results.find((x) => x.itemId === row.id);
        return hit ? { ...row, status: hit.status, message: hit.message } : row;
      }) ?? null);
      setDone(Math.min(i + 3, rows.length));
    }
    setRunning(false);
    router.refresh();
  }

  const maxCost = rows ? rows.length * costPerImage : 0;
  const fmt = (n: number) => n.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <>
      <Button variant="ghost" onClick={openDialog}>
        <ImageIcon aria-hidden className="h-4 w-4" strokeWidth={1.5} />
        <span className="hidden sm:inline">Bilder vereinheitlichen</span>
      </Button>
      <Dialog
        open={open}
        onClose={() => !running && setOpen(false)}
        title="Bilder vereinheitlichen"
        description="Jedes Teil bekommt als Hauptbild ein Produktfoto: einzeln, ohne Model, auf weißem Hintergrund. Die übrigen Bilder bleiben erhalten."
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={running}>
              {done && !running ? "Schließen" : "Abbrechen"}
            </Button>
            {!(done && !running) && (
              <Button onClick={run} disabled={running || !rows?.length}>
                {running ? `Wird bearbeitet … ${done}/${rows?.length ?? 0}` : "Starten"}
              </Button>
            )}
          </>
        }
      >
        {rows === null ? (
          <p className="text-sm text-muted">Wird geprüft …</p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-ink-soft">Alle Teile haben bereits ein einheitliches Produktfoto.</p>
        ) : (
          <div className="space-y-4">
            <p className="text-sm leading-relaxed text-ink-soft">
              {rows.length} {rows.length === 1 ? "Teil wird" : "Teile werden"} geprüft. Liegt im Shop bereits ein Foto auf Weiß vor, wird es kostenlos übernommen.
              {imageAiAvailable
                ? ` Sonst erzeugt Google Gemini ein Produktfoto (ca. ${fmt(costPerImage)} USD pro Teil, höchstens ca. ${fmt(maxCost)} USD insgesamt).`
                : " Für Teile ohne solches Foto wird Google Gemini benötigt (nicht eingerichtet) – diese werden übersprungen."}
            </p>
            <ul className="max-h-72 divide-y divide-line overflow-y-auto rounded-sm border border-line text-sm">
              {rows.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 px-3 py-2">
                  <span className="truncate text-ink">{r.name}</span>
                  <span className="shrink-0 text-xs text-muted" title={r.message}>
                    {r.status ? LABEL[r.status] ?? r.status : running ? "…" : ""}
                  </span>
                </li>
              ))}
            </ul>
            <FieldError>{error}</FieldError>
          </div>
        )}
      </Dialog>
    </>
  );
}
