"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw, Sparkles, Trash2, UserRound } from "lucide-react";
import { deleteVisualization, visualizeOutfitAction } from "@/app/(app)/outfits/actions";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/input";
import { MODEL_TYPES, type ModelType } from "@/lib/outfits/visualization";

/** „Outfit am KI-Model“: erzeugt per Google Gemini ein Foto eines KI-Models, das das ganze Outfit trägt. */
export function OutfitModelView({
  outfitId, imageUrl, current, savedModelType, configured, costUsd,
}: {
  outfitId: string;
  imageUrl: string | null;
  current: boolean;
  savedModelType: ModelType | null;
  configured: boolean;
  costUsd: number;
}) {
  const router = useRouter();
  const [modelType, setModelType] = useState<ModelType>(savedModelType ?? "male");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const cost = `ca. ${costUsd.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 3 })} USD`;

  function generate() {
    setError(null);
    start(async () => {
      const r = await visualizeOutfitAction(outfitId, modelType);
      if (!r.ok) setError(r.error);
      else router.refresh();
    });
  }

  const typePicker = (
    <div role="radiogroup" aria-label="Model" className="flex rounded-full border border-line p-0.5">
      {(Object.entries(MODEL_TYPES) as [ModelType, string][]).map(([k, label]) => (
        <button
          key={k}
          type="button"
          role="radio"
          aria-checked={modelType === k}
          onClick={() => setModelType(k)}
          disabled={pending}
          className={`h-7 rounded-full px-3 text-xs transition-colors ${modelType === k ? "bg-ink text-on-ink" : "text-ink-soft hover:text-ink"}`}
        >
          {label}
        </button>
      ))}
    </div>
  );

  if (!configured && !imageUrl) {
    return (
      <div className="rounded-(--radius-card) border border-dashed border-line-strong p-5 text-sm leading-relaxed text-muted">
        <p className="mb-1 font-medium text-ink-soft">Outfit am KI-Model</p>
        Für diese Funktion wird ein Google-Gemini-Schlüssel benötigt (<code className="text-xs">GEMINI_API_KEY</code>). Jedes Bild ist
        kostenpflichtig ({cost}).
      </div>
    );
  }

  return (
    <section aria-labelledby="model-h" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="model-h" className="eyebrow">Am Model</h2>
        {configured && typePicker}
      </div>

      {imageUrl ? (
        <figure className="space-y-2">
          <div className="relative overflow-hidden rounded-(--radius-card) border border-line bg-sunken">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={imageUrl} alt="KI-generiertes Model trägt dieses Outfit" className={`aspect-[3/4] w-full object-cover ${pending ? "opacity-40" : ""}`} />
            {pending && <p className="absolute inset-0 flex items-center justify-center text-sm text-ink">Neues Bild wird erzeugt …</p>}
          </div>
          <figcaption className="text-xs text-muted">
            KI-generierte Visualisierung – Schnitt, Farbe und Details können vom Original abweichen.
            {!current && <span className="block text-ink-soft">Das Outfit wurde seitdem geändert. Erzeuge das Bild neu, um den aktuellen Stand zu sehen.</span>}
          </figcaption>
          {configured && (
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={generate} disabled={pending}>
                <RefreshCw aria-hidden className="h-3.5 w-3.5" strokeWidth={1.5} /> Neu erzeugen ({cost})
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const r = await deleteVisualization(outfitId);
                    if (!r.ok) setError(r.error);
                    else router.refresh();
                  })
                }
              >
                <Trash2 aria-hidden className="h-3.5 w-3.5" strokeWidth={1.5} /> Bild entfernen
              </Button>
            </div>
          )}
        </figure>
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-(--radius-card) border border-dashed border-line-strong px-6 py-8 text-center">
          <UserRound aria-hidden className="h-7 w-7 text-taupe" strokeWidth={1} />
          <p className="max-w-xs text-sm leading-relaxed text-muted">
            {pending
              ? "Das KI-Model wird eingekleidet … Das dauert meist 10–30 Sekunden."
              : "Lass ein KI-generiertes Model das komplette Outfit tragen – auf Basis deiner Produktbilder."}
          </p>
          <Button onClick={generate} disabled={pending}>
            <Sparkles aria-hidden className="h-4 w-4" strokeWidth={1.5} />
            {pending ? "Wird erzeugt …" : `Am Model anzeigen (${cost})`}
          </Button>
        </div>
      )}
      <FieldError>{error}</FieldError>
    </section>
  );
}
