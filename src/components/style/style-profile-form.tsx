"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveStyleProfile } from "@/app/(app)/style-profile/actions";
import { Button } from "@/components/ui/button";
import { ChipInput } from "@/components/ui/chip-input";
import { FieldError, Input, Label } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { SIZE_FIELDS, type SizeField } from "@/lib/style/schema";
import { COLOR_NAMES, FITS, MATERIAL_SUGGESTIONS, OCCASION_SUGGESTIONS, STYLES, type StyleKey } from "@/lib/wardrobe/vocabulary";
import { cn } from "@/lib/utils";

export type StyleProfileValues = {
  style_weights: Partial<Record<StyleKey, 0.5 | 1>>;
  preferred_colors: string[];
  disliked_colors: string[];
  preferred_fits: string[];
  preferred_materials: string[];
  preferred_brands: string[];
  preferred_shops: string[];
  work_occasions: string[];
  private_occasions: string[];
  general_notes: string | null;
  height_cm: number | null;
  sizes: Partial<Record<SizeField, string>>;
  fit_notes: string | null;
};

const LEVELS: { value: 0 | 0.5 | 1; label: string }[] = [
  { value: 0, label: "–" },
  { value: 0.5, label: "etwas" },
  { value: 1, label: "stark" },
];

export function StyleProfileForm({ initial, brandSuggestions }: { initial: StyleProfileValues; brandSuggestions: string[] }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [height, setHeight] = useState(initial.height_cm?.toString() ?? "");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const set = <K extends keyof StyleProfileValues>(k: K, val: StyleProfileValues[K]) => setV((cur) => ({ ...cur, [k]: val }));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const h = height.trim() ? Number(height) : null;
    start(async () => {
      const r = await saveStyleProfile({ ...v, height_cm: h != null && Number.isFinite(h) ? Math.round(h) : null, sizes: v.sizes as Record<string, string> } as never);
      setMsg(r.ok ? { ok: true, text: "Stilprofil gespeichert." } : { ok: false, text: r.error });
      if (r.ok) router.refresh();
    });
  }

  const section = "space-y-5 border-t border-line pt-8";
  return (
    <form onSubmit={submit} className="space-y-10">
      <section aria-labelledby="sp-styles" className="space-y-4">
        <div>
          <h2 id="sp-styles" className="font-display text-2xl text-ink">Stilrichtungen</h2>
          <p className="mt-1 text-sm text-muted">Kombiniere mehrere Richtungen und gewichte sie (höchstens sechs).</p>
        </div>
        <ul className="grid gap-x-8 gap-y-2 sm:grid-cols-2">
          {(Object.entries(STYLES) as [StyleKey, string][]).map(([k, label]) => {
            const current = v.style_weights[k] ?? 0;
            return (
              <li key={k} className="flex items-center justify-between gap-3 py-1">
                <span className="text-sm text-ink">{label}</span>
                <div role="radiogroup" aria-label={`Gewichtung ${label}`} className="flex rounded-full border border-line p-0.5">
                  {LEVELS.map((l) => (
                    <button
                      key={l.value}
                      type="button"
                      role="radio"
                      aria-checked={current === l.value}
                      onClick={() => {
                        const next = { ...v.style_weights };
                        if (l.value === 0) delete next[k];
                        else next[k] = l.value;
                        set("style_weights", next);
                      }}
                      className={cn("h-7 min-w-12 rounded-full px-2 text-xs transition-colors", current === l.value ? "bg-ink text-on-ink" : "text-ink-soft hover:text-ink")}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="sp-colors" className={section}>
        <h2 id="sp-colors" className="font-display text-2xl text-ink">Farben, Materialien, Passform</h2>
        <div className="grid gap-5 md:grid-cols-2">
          <div>
            <Label htmlFor="sp-pc">Lieblingsfarben</Label>
            <ChipInput id="sp-pc" value={v.preferred_colors} onChange={(x) => set("preferred_colors", x)} suggestions={COLOR_NAMES} max={20} />
          </div>
          <div>
            <Label htmlFor="sp-dc">Farben, die du nicht magst</Label>
            <ChipInput id="sp-dc" value={v.disliked_colors} onChange={(x) => set("disliked_colors", x)} suggestions={COLOR_NAMES} max={20} />
          </div>
          <div>
            <Label htmlFor="sp-mat">Bevorzugte Materialien</Label>
            <ChipInput id="sp-mat" value={v.preferred_materials} onChange={(x) => set("preferred_materials", x)} suggestions={MATERIAL_SUGGESTIONS} max={20} />
          </div>
          <div>
            <Label htmlFor="sp-fit">Bevorzugte Passformen</Label>
            <ChipInput id="sp-fit" value={v.preferred_fits} onChange={(x) => set("preferred_fits", x)} suggestions={FITS} max={10} />
          </div>
        </div>
      </section>

      <section aria-labelledby="sp-body" className={section}>
        <div>
          <h2 id="sp-body" className="font-display text-2xl text-ink">Maße und Größen</h2>
          <p className="mt-1 text-sm text-muted">Alles optional. Hilft bei Passform-Hinweisen und später bei Kaufempfehlungen.</p>
        </div>
        <div className="grid gap-5 sm:grid-cols-3">
          <div>
            <Label htmlFor="sp-height">Körpergröße (cm)</Label>
            <Input id="sp-height" type="number" inputMode="numeric" min={120} max={230} value={height} onChange={(e) => setHeight(e.target.value)} />
          </div>
          {(Object.entries(SIZE_FIELDS) as [SizeField, string][]).map(([k, label]) => (
            <div key={k}>
              <Label htmlFor={`sp-size-${k}`}>{label}</Label>
              <Input id={`sp-size-${k}`} value={v.sizes[k] ?? ""} maxLength={20} onChange={(e) => set("sizes", { ...v.sizes, [k]: e.target.value })} />
            </div>
          ))}
        </div>
        <div>
          <Label htmlFor="sp-fitnotes">Proportionen und Passform-Anforderungen</Label>
          <Textarea id="sp-fitnotes" rows={2} maxLength={1000} value={v.fit_notes ?? ""} onChange={(e) => set("fit_notes", e.target.value || null)} placeholder="z. B. lange Arme, breite Schultern, Hosen lieber mit höherem Bund" />
        </div>
      </section>

      <section aria-labelledby="sp-life" className={section}>
        <h2 id="sp-life" className="font-display text-2xl text-ink">Alltag, Marken und Shops</h2>
        <div className="grid gap-5 md:grid-cols-2">
          <div>
            <Label htmlFor="sp-work">Berufliche Anlässe</Label>
            <ChipInput id="sp-work" value={v.work_occasions} onChange={(x) => set("work_occasions", x)} suggestions={OCCASION_SUGGESTIONS} max={15} />
          </div>
          <div>
            <Label htmlFor="sp-priv">Private Anlässe</Label>
            <ChipInput id="sp-priv" value={v.private_occasions} onChange={(x) => set("private_occasions", x)} suggestions={OCCASION_SUGGESTIONS} max={15} />
          </div>
          <div>
            <Label htmlFor="sp-brands">Bevorzugte Marken</Label>
            <ChipInput id="sp-brands" value={v.preferred_brands} onChange={(x) => set("preferred_brands", x)} suggestions={brandSuggestions} max={30} />
          </div>
          <div>
            <Label htmlFor="sp-shops">Bevorzugte Shops</Label>
            <ChipInput id="sp-shops" value={v.preferred_shops} onChange={(x) => set("preferred_shops", x)} max={30} />
          </div>
        </div>
        <div>
          <Label htmlFor="sp-notes">Was sollte dein Stylist sonst über dich wissen?</Label>
          <Textarea id="sp-notes" rows={3} maxLength={4000} value={v.general_notes ?? ""} onChange={(e) => set("general_notes", e.target.value || null)} placeholder="z. B. trage im Büro selten Krawatte, mag keine großen Logos" />
        </div>
      </section>

      <div className="flex items-center gap-4">
        <Button type="submit" disabled={pending}>{pending ? "Wird gespeichert …" : "Stilprofil speichern"}</Button>
        {msg && (msg.ok ? <p role="status" className="text-sm text-success">{msg.text}</p> : <FieldError>{msg.text}</FieldError>)}
      </div>
    </form>
  );
}
