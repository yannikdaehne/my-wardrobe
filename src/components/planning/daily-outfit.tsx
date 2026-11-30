"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Check, RefreshCw } from "lucide-react";
import { confirmWornAction, wearTodayAction } from "@/app/(app)/calendar/actions";
import type { DailyView } from "@/lib/db/planning";
import { OutfitTile } from "@/components/outfits/outfit-tile";
import { Button, buttonClasses } from "@/components/ui/button";

/** Outfit des Tages: geplanter Eintrag oder berechneter Vorschlag; „Heute getragen“ bestätigt ausdrücklich. */
export function DailyOutfit({ view }: { view: DailyView }) {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const planned = view.entries.find((e) => e.outfit && e.status !== "skipped");
  const run = (task: () => Promise<{ ok: boolean; error?: string }>) => {
    setError(null);
    start(async () => {
      const r = await task();
      if (!r.ok) setError(r.error ?? "Fehler");
      router.refresh();
    });
  };

  if (planned?.outfit) {
    const worn = planned.status === "worn";
    return (
      <div className="grid gap-5 sm:grid-cols-[10rem_1fr]">
        <div className="w-40"><OutfitTile outfit={planned.outfit} /></div>
        <div className="space-y-3">
          <p className="text-sm text-ink-soft">{worn ? "Heute getragen." : "Für heute geplant."}</p>
          {planned.occasion && <p className="text-sm text-muted">Anlass: {planned.occasion}</p>}
          {!worn && (
            <Button size="sm" onClick={() => run(() => confirmWornAction(planned.id))} disabled={pending}>
              <Check aria-hidden className="h-3.5 w-3.5" /> Getragen
            </Button>
          )}
          <Link href="/calendar" className="block text-xs text-muted underline-offset-4 hover:text-ink hover:underline">Im Kalender ansehen</Link>
          {error && <p role="alert" className="text-xs text-danger">{error}</p>}
        </div>
      </div>
    );
  }

  if (!view.suggestions.length) {
    return (
      <p className="text-sm leading-relaxed text-muted">
        {view.outfitCount === 0 ? (
          <>Speichere zuerst ein paar Outfits – oder lass dir welche im <Link href="/generator" className="text-ink underline underline-offset-4">Outfit-Generator</Link> erstellen.</>
        ) : (
          <>Heute passt keines deiner Outfits (Teile in der Wäsche oder nicht wettergerecht). Der <Link href="/generator" className="text-ink underline underline-offset-4">Outfit-Generator</Link> stellt dir ein neues zusammen.</>
        )}
      </p>
    );
  }

  const s = view.suggestions[index % view.suggestions.length];
  return (
    <div className="grid gap-5 sm:grid-cols-[10rem_1fr]">
      <div className="w-40"><OutfitTile outfit={s.outfit} /></div>
      <div className="space-y-3">
        {s.reasons.length > 0 && <p className="text-sm text-ink-soft">{s.reasons.join(" · ")}</p>}
        {s.warnings.length > 0 && <p className="text-xs text-muted">Hinweis: {s.warnings.join(" · ")}</p>}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => run(() => wearTodayAction(s.outfitId))} disabled={pending}>
            <Check aria-hidden className="h-3.5 w-3.5" /> Heute getragen
          </Button>
          {view.suggestions.length > 1 && (
            <Button size="sm" variant="ghost" onClick={() => setIndex((i) => i + 1)} disabled={pending}>
              <RefreshCw aria-hidden className="h-3.5 w-3.5" /> Anderer Vorschlag ({(index % view.suggestions.length) + 1}/{view.suggestions.length})
            </Button>
          )}
        </div>
        <Link href="/calendar" className={buttonClasses("ghost", "sm", "px-0")}>Woche planen →</Link>
        {error && <p role="alert" className="text-xs text-danger">{error}</p>}
      </div>
    </div>
  );
}
