"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveStyleProfile } from "@/app/(app)/style-profile/actions";
import { Button } from "@/components/ui/button";
import { ChipInput } from "@/components/ui/chip-input";
import { FieldError, Input, Label } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Choice, options, Toggles } from "@/components/ui/choice";
import { Select } from "@/components/ui/select";
import {
  BODY_TYPES, BUDGET_LEVELS, DEPARTMENTS, DRESS_CODES, FACIAL_HAIR, HAIR_COLORS, HAIR_LENGTHS, HOBBY_SUGGESTIONS,
  type ModelAppearance, type PersonalProfile, SHOPPING_VALUES, SKIN_TONES,
} from "@/lib/style/personal";
import { SIZE_FIELDS, type SizeField } from "@/lib/style/schema";
import { COLOR_NAMES, FITS, MATERIAL_SUGGESTIONS, OCCASION_SUGGESTIONS, STYLES, type StyleKey } from "@/lib/wardrobe/vocabulary";
import { cn } from "@/lib/utils";

export type StyleProfileValues = Omit<PersonalProfile, "height_cm"> & {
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
  const [birthYear, setBirthYear] = useState(initial.birth_year?.toString() ?? "");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const set = <K extends keyof StyleProfileValues>(k: K, val: StyleProfileValues[K]) => setV((cur) => ({ ...cur, [k]: val }));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const num = (x: string) => {
      const n = x.trim() ? Number(x) : null;
      return n != null && Number.isFinite(n) ? Math.round(n) : null;
    };
    start(async () => {
      const r = await saveStyleProfile({ ...v, height_cm: num(height), birth_year: num(birthYear), sizes: v.sizes as Record<string, string> } as never);
      setMsg(r.ok ? { ok: true, text: "Stilprofil gespeichert." } : { ok: false, text: r.error });
      if (r.ok) router.refresh();
    });
  }

  const section = "space-y-5 border-t border-line pt-8";
  const setLook = (k: keyof ModelAppearance, val: string | null) => {
    const next = { ...v.model_appearance } as Record<string, string>;
    if (val) next[k] = val;
    else delete next[k];
    set("model_appearance", next as ModelAppearance);
  };
  const isSuggested = (h: string) => HOBBY_SUGGESTIONS.some((s) => s.toLowerCase() === h.toLowerCase());
  return (
    <form onSubmit={submit} className="space-y-10">
      <section aria-labelledby="sp-about" className="space-y-5">
        <div>
          <h2 id="sp-about" className="font-display text-2xl text-ink">Über dich</h2>
          <p className="mt-1 text-sm text-muted">Alles optional. Macht Kaufideen, Produktsuche, Outfit-Vorschläge und Model-Bilder persönlicher.</p>
        </div>
        <div className="grid gap-5 sm:grid-cols-3">
          <div>
            <Label htmlFor="sp-dep">Mode</Label>
            <Select id="sp-dep" value={v.department ?? ""} onChange={(e) => set("department", (e.target.value || null) as StyleProfileValues["department"])}>
              <option value="">Keine Angabe</option>
              {options(DEPARTMENTS).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </Select>
          </div>
          <div>
            <Label htmlFor="sp-year">Geburtsjahr</Label>
            <Input id="sp-year" inputMode="numeric" value={birthYear} onChange={(e) => setBirthYear(e.target.value.replace(/\D/g, "").slice(0, 4))} />
          </div>
          <div>
            <Label htmlFor="sp-job">Beruf</Label>
            <Input id="sp-job" value={v.occupation ?? ""} maxLength={100} onChange={(e) => set("occupation", e.target.value || null)} />
          </div>
        </div>
        <div>
          <p className="mb-2 text-sm text-ink">Kleiderordnung bei der Arbeit</p>
          <Choice label="Kleiderordnung" items={options(DRESS_CODES)} value={v.dress_code} onChange={(x) => set("dress_code", x)} columns={3} />
        </div>
        <div className="space-y-3">
          <p className="text-sm text-ink">Freizeit und Hobbys</p>
          <Toggles label="Hobbys" items={HOBBY_SUGGESTIONS.map((h) => ({ value: h, label: h }))} value={v.hobbies} onChange={(x) => set("hobbies", x.slice(0, 15))} />
          <ChipInput
            ariaLabel="Weitere Hobbys"
            value={v.hobbies.filter((h) => !isSuggested(h))}
            onChange={(custom) => set("hobbies", [...v.hobbies.filter(isSuggested), ...custom].slice(0, 15))}
            max={15}
            placeholder="Weitere Hobbys eintippen"
          />
        </div>
        <div className="grid gap-5 md:grid-cols-2">
          <div>
            <p className="mb-2 text-sm text-ink">Preisniveau</p>
            <Choice label="Preisniveau" items={options(BUDGET_LEVELS)} value={v.budget_level} onChange={(x) => set("budget_level", x)} />
          </div>
          <div>
            <p className="mb-2 text-sm text-ink">Beim Kauf wichtig</p>
            <Toggles label="Beim Kauf wichtig" items={SHOPPING_VALUES.map((x) => ({ value: x, label: x }))} value={v.shopping_values} onChange={(x) => set("shopping_values", x.slice(0, 10))} />
          </div>
        </div>
      </section>

      <section aria-labelledby="sp-styles" className={section}>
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
          <p className="mb-2 text-sm text-ink">Körperbau</p>
          <Choice label="Körperbau" items={options(BODY_TYPES)} value={v.body_type} onChange={(x) => set("body_type", x)} columns={3} />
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

      <section aria-labelledby="sp-model" className={section}>
        <div>
          <h2 id="sp-model" className="font-display text-2xl text-ink">KI-Model in Outfit-Bildern</h2>
          <p className="mt-1 text-sm text-muted">
            Ein erfundener Mensch mit ähnlicher Statur und ähnlichem Aussehen – nie ein Abbild von dir. Geht nur beim Erzeugen eines Bilds an Google Gemini,
            zusammen mit Altersgruppe, Größe und Körperbau.
          </p>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          {([
            ["skin_tone", "Hautton", SKIN_TONES],
            ["hair_color", "Haarfarbe", HAIR_COLORS],
            ["hair_length", "Haarlänge", HAIR_LENGTHS],
            ["facial_hair", "Bart (nur bei Männern)", FACIAL_HAIR],
          ] as const).map(([k, label, opts]) => (
            <div key={k}>
              <Label htmlFor={`sp-look-${k}`}>{label}</Label>
              <Select id={`sp-look-${k}`} value={v.model_appearance[k] ?? ""} onChange={(e) => setLook(k, e.target.value || null)}>
                <option value="">Keine Angabe</option>
                {options(opts as Record<string, string>).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </Select>
            </div>
          ))}
        </div>
      </section>

      <div className="flex items-center gap-4">
        <Button type="submit" disabled={pending}>{pending ? "Wird gespeichert …" : "Stilprofil speichern"}</Button>
        {msg && (msg.ok ? <p role="status" className="text-sm text-success">{msg.text}</p> : <FieldError>{msg.text}</FieldError>)}
      </div>
    </form>
  );
}
