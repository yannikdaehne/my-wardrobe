"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { completeOnboarding } from "@/app/welcome/actions";
import { Button } from "@/components/ui/button";
import { ChipInput } from "@/components/ui/chip-input";
import { FieldError, Input, Label } from "@/components/ui/input";
import {
  BODY_TYPES, BUDGET_LEVELS, DEPARTMENTS, DRESS_CODES, FACIAL_HAIR, HAIR_COLORS, HAIR_LENGTHS, HOBBY_SUGGESTIONS,
  type PersonalProfile, SHOPPING_VALUES, SKIN_TONES,
} from "@/lib/style/personal";
import { COLOR_NAMES, STYLES, type StyleKey } from "@/lib/wardrobe/vocabulary";
import { Choice, options, Toggles } from "@/components/ui/choice";

export type OnboardingValues = PersonalProfile & {
  style_weights: Partial<Record<StyleKey, 0.5 | 1>>;
  preferred_colors: string[];
  disliked_colors: string[];
};

const STEPS = ["intro", "department", "age", "body", "work", "hobbies", "style", "shopping", "model", "done"] as const;
type Step = (typeof STEPS)[number];

/**
 * Kurzer Fragenkatalog nach der Registrierung: eine Frage je Schritt, alles optional.
 * Gespeichert wird erst am Ende; „Überspringen“ blendet den Katalog dauerhaft aus
 * (alle Angaben bleiben im Stilprofil änderbar).
 */
export function Onboarding({ initial, name, repeat }: { initial: OnboardingValues; name: string | null; repeat: boolean }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [i, setI] = useState(0);
  const [birthYear, setBirthYear] = useState(initial.birth_year?.toString() ?? "");
  const [height, setHeight] = useState(initial.height_cm?.toString() ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const heading = useRef<HTMLHeadingElement>(null);
  const step: Step = STEPS[i];
  const set = <K extends keyof OnboardingValues>(k: K, val: OnboardingValues[K]) => setV((cur) => ({ ...cur, [k]: val }));
  const setLook = (k: keyof OnboardingValues["model_appearance"], val: string | null) =>
    setV((cur) => {
      const next = { ...cur.model_appearance } as Record<string, string>;
      if (val) next[k] = val;
      else delete next[k];
      return { ...cur, model_appearance: next as OnboardingValues["model_appearance"] };
    });

  useEffect(() => {
    if (i > 0) heading.current?.focus();
  }, [i]);

  const year = new Date().getFullYear();
  function validate(): string | null {
    if (step === "age" && birthYear.trim()) {
      const y = Number(birthYear);
      if (!Number.isInteger(y) || y < year - 100 || y > year - 14) return `Bitte ein Geburtsjahr zwischen ${year - 100} und ${year - 14} angeben.`;
    }
    if (step === "body" && height.trim()) {
      const h = Number(height);
      if (!Number.isFinite(h) || h < 120 || h > 230) return "Körpergröße zwischen 120 und 230 cm.";
    }
    return null;
  }

  function next() {
    const problem = validate();
    setError(problem);
    if (problem) return;
    if (STEPS[i + 1] === "done") return save();
    setI(i + 1);
  }

  function save() {
    setError(null);
    const num = (s: string) => (s.trim() ? Math.round(Number(s)) : null);
    start(async () => {
      const r = await completeOnboarding({ ...v, birth_year: num(birthYear), height_cm: num(height) });
      if (!r.ok) return setError(r.error);
      setI(STEPS.indexOf("done"));
    });
  }

  function skip() {
    if (repeat) return router.push("/style-profile");
    start(async () => {
      const r = await completeOnboarding(null);
      if (!r.ok) return setError(r.error);
      router.replace("/");
    });
  }

  const progress = Math.round((i / (STEPS.length - 1)) * 100);
  const title: Record<Step, string> = {
    intro: name ? `Willkommen, ${name}.` : "Willkommen.",
    department: "Welche Mode trägst du?",
    age: "Wie alt bist du?",
    body: "Wie bist du gebaut?",
    work: "Was machst du beruflich?",
    hobbies: "Was machst du in deiner Freizeit?",
    style: "Welcher Stil gefällt dir?",
    shopping: "Wie kaufst du ein?",
    model: "Wie soll dein KI-Model aussehen?",
    done: "Fertig – danke!",
  };
  const lead: Partial<Record<Step, string>> = {
    department: "Bestimmt, in welcher Abteilung Kaufideen gesucht werden und wer in Outfit-Bildern zu sehen ist.",
    age: "Nur das Jahrzehnt wird genutzt – für Schnitte und Kaufideen, die zu dir passen.",
    body: "Hilft bei Passform-Tipps, Schnitten in Kaufideen und einem Model mit ähnlicher Statur.",
    work: "Damit Vorschläge zu deinem Arbeitsalltag passen und dort Lücken erkannt werden.",
    hobbies: "Mehrfachauswahl. Eigene Einträge kannst du unten ergänzen.",
    style: "Mehrfachauswahl. Feiner gewichten kannst du später im Stilprofil.",
    shopping: "Damit Kaufideen in deinem Preisrahmen liegen.",
    model: "Für „Outfit am KI-Model“: ein erfundener Mensch mit ähnlichem Aussehen – nie ein Abbild von dir.",
  };

  return (
    <div className="flex flex-1 flex-col">
      <div className="mt-8 flex items-center gap-4">
        <div className="h-1 flex-1 overflow-hidden rounded-full bg-line" role="progressbar" aria-label="Fortschritt" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
          <div className="h-full bg-ink transition-[width] duration-500" style={{ width: `${progress}%` }} />
        </div>
        {step !== "done" && (
          <button type="button" onClick={skip} disabled={pending} className="text-sm text-muted underline-offset-4 hover:text-ink hover:underline">
            {repeat ? "Abbrechen" : "Überspringen"}
          </button>
        )}
      </div>

      <form
        className="mt-12 flex flex-1 flex-col"
        onSubmit={(e) => {
          e.preventDefault();
          next();
        }}
      >
        {i > 0 && step !== "done" && <p className="eyebrow mb-3">Frage {i} von {STEPS.length - 2}</p>}
        <h1 ref={heading} tabIndex={-1} className="font-display text-4xl leading-tight text-ink outline-none md:text-5xl">{title[step]}</h1>
        {lead[step] && <p className="mt-3 max-w-lg text-[15px] leading-relaxed text-muted">{lead[step]}</p>}

        <div className="mt-8 space-y-6 pb-10">
          {step === "intro" && (
            <div className="max-w-lg space-y-4 text-[15px] leading-relaxed text-ink-soft">
              <p>Acht kurze Fragen, damit Outfit-Vorschläge, Kaufideen und Outfit-Bilder zu dir passen. Das dauert etwa zwei Minuten.</p>
              <p>Jede Frage ist freiwillig. Alles lässt sich später im Stilprofil ändern oder löschen.</p>
              <p className="text-sm text-muted">
                Deine Angaben bleiben in deinem Konto. Für KI-Funktionen wird nur das Nötige übermittelt, zum Beispiel deine Altersgruppe statt deines Geburtsjahrs.
              </p>
            </div>
          )}

          {step === "department" && <Choice label="Mode" items={options(DEPARTMENTS)} value={v.department} onChange={(x) => set("department", x)} columns={3} />}

          {step === "age" && (
            <div className="max-w-xs">
              <Label htmlFor="ob-year">Geburtsjahr</Label>
              <Input id="ob-year" inputMode="numeric" autoComplete="bday-year" value={birthYear} onChange={(e) => setBirthYear(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder={`z. B. ${year - 30}`} />
            </div>
          )}

          {step === "body" && (
            <>
              <div className="max-w-xs">
                <Label htmlFor="ob-height">Körpergröße (cm)</Label>
                <Input id="ob-height" inputMode="numeric" value={height} onChange={(e) => setHeight(e.target.value.replace(/\D/g, "").slice(0, 3))} placeholder="z. B. 180" />
              </div>
              <div>
                <p className="mb-2 text-sm text-ink">Körperbau</p>
                <Choice label="Körperbau" items={options(BODY_TYPES)} value={v.body_type} onChange={(x) => set("body_type", x)} />
              </div>
            </>
          )}

          {step === "work" && (
            <>
              <div className="max-w-md">
                <Label htmlFor="ob-job">Beruf</Label>
                <Input id="ob-job" value={v.occupation ?? ""} maxLength={100} onChange={(e) => set("occupation", e.target.value || null)} placeholder="z. B. Unternehmensberater, Lehrerin, Student" />
              </div>
              <div>
                <p className="mb-2 text-sm text-ink">Kleiderordnung bei der Arbeit</p>
                <Choice label="Kleiderordnung" items={options(DRESS_CODES)} value={v.dress_code} onChange={(x) => set("dress_code", x)} />
              </div>
            </>
          )}

          {step === "hobbies" && (
            <>
              <Toggles label="Hobbys" items={HOBBY_SUGGESTIONS.map((h) => ({ value: h, label: h }))} value={v.hobbies} onChange={(x) => set("hobbies", x.slice(0, 15))} />
              <div className="max-w-md">
                <Label htmlFor="ob-hobby">Weitere Hobbys</Label>
                <ChipInput
                  id="ob-hobby"
                  value={v.hobbies.filter((h) => !HOBBY_SUGGESTIONS.some((s) => s.toLowerCase() === h.toLowerCase()))}
                  onChange={(custom) => set("hobbies", [...v.hobbies.filter((h) => HOBBY_SUGGESTIONS.some((s) => s.toLowerCase() === h.toLowerCase())), ...custom].slice(0, 15))}
                  max={15}
                  placeholder="Eintippen und Enter drücken"
                />
              </div>
            </>
          )}

          {step === "style" && (
            <>
              <Toggles
                label="Stilrichtungen"
                items={Object.entries(STYLES).map(([k, label]) => ({ value: k, label }))}
                value={Object.keys(v.style_weights)}
                onChange={(keys) =>
                  set("style_weights", Object.fromEntries(keys.slice(0, 6).map((k) => [k, v.style_weights[k as StyleKey] ?? 1])) as OnboardingValues["style_weights"])
                }
              />
              <div className="grid gap-5 md:grid-cols-2">
                <div>
                  <Label htmlFor="ob-pc">Lieblingsfarben</Label>
                  <ChipInput id="ob-pc" value={v.preferred_colors} onChange={(x) => set("preferred_colors", x)} suggestions={COLOR_NAMES} max={20} />
                </div>
                <div>
                  <Label htmlFor="ob-dc">Farben, die du nicht magst</Label>
                  <ChipInput id="ob-dc" value={v.disliked_colors} onChange={(x) => set("disliked_colors", x)} suggestions={COLOR_NAMES} max={20} />
                </div>
              </div>
            </>
          )}

          {step === "shopping" && (
            <>
              <div>
                <p className="mb-2 text-sm text-ink">Preisniveau</p>
                <Choice label="Preisniveau" items={options(BUDGET_LEVELS)} value={v.budget_level} onChange={(x) => set("budget_level", x)} />
              </div>
              <div>
                <p className="mb-2 text-sm text-ink">Darauf achte ich beim Kauf</p>
                <Toggles label="Worauf du beim Kauf achtest" items={SHOPPING_VALUES.map((s) => ({ value: s, label: s }))} value={v.shopping_values} onChange={(x) => set("shopping_values", x.slice(0, 10))} />
              </div>
            </>
          )}

          {step === "model" && (
            <>
              <div>
                <p className="mb-2 text-sm text-ink">Hautton</p>
                <Choice label="Hautton" items={options(SKIN_TONES)} value={v.model_appearance.skin_tone} onChange={(x) => setLook("skin_tone", x)} columns={3} />
              </div>
              <div>
                <p className="mb-2 text-sm text-ink">Haarfarbe</p>
                <Choice label="Haarfarbe" items={options(HAIR_COLORS)} value={v.model_appearance.hair_color} onChange={(x) => setLook("hair_color", x)} columns={3} />
              </div>
              {v.model_appearance.hair_color !== "none" && (
                <div>
                  <p className="mb-2 text-sm text-ink">Haarlänge</p>
                  <Choice label="Haarlänge" items={options(HAIR_LENGTHS)} value={v.model_appearance.hair_length} onChange={(x) => setLook("hair_length", x)} columns={3} />
                </div>
              )}
              {v.department !== "women" && (
                <div>
                  <p className="mb-2 text-sm text-ink">Bart</p>
                  <Choice label="Bart" items={options(FACIAL_HAIR)} value={v.model_appearance.facial_hair} onChange={(x) => setLook("facial_hair", x)} columns={3} />
                </div>
              )}
              <p className="text-xs leading-relaxed text-muted">
                Diese Angaben gehen nur beim Erzeugen eines Model-Bilds an Google Gemini, zusammen mit Altersgruppe, Größe und Körperbau.
              </p>
            </>
          )}

          {step === "done" && (
            <div className="max-w-lg space-y-4 text-[15px] leading-relaxed text-ink-soft">
              <p>Deine Angaben sind gespeichert. Ab jetzt berücksichtigen Outfit-Vorschläge, Kaufideen, Produktsuche und Outfit-Bilder dein Profil.</p>
              <p className="text-sm text-muted">Ändern kannst du alles jederzeit unter „Stilprofil“.</p>
            </div>
          )}
        </div>

        <div className="mt-6"><FieldError>{error}</FieldError></div>

        <div className="sticky bottom-0 mt-auto -mx-page flex items-center justify-between gap-3 border-t border-line/60 bg-canvas/95 px-page pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-sm">
          {i > 0 && step !== "done" ? (
            <Button type="button" variant="ghost" onClick={() => { setError(null); setI(i - 1); }} disabled={pending}>
              <ArrowLeft aria-hidden className="h-4 w-4" /> Zurück
            </Button>
          ) : <span />}
          {step === "done" ? (
            <Button type="button" onClick={() => router.replace(repeat ? "/style-profile" : "/")}>
              {repeat ? "Zum Stilprofil" : "Zur Übersicht"}
            </Button>
          ) : (
            <Button type="submit" disabled={pending}>
              {pending ? "Wird gespeichert …" : step === "intro" ? "Los geht’s" : STEPS[i + 1] === "done" ? "Speichern" : "Weiter"}
            </Button>
          )}
        </div>
      </form>
    </div>
  );
}
