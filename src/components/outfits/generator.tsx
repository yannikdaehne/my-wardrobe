"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { Lock, LockOpen, Plus, RefreshCw, Repeat, Sparkles, ThumbsDown, ThumbsUp, X } from "lucide-react";
import { discardSuggestionImages, generateOutfitsAction, visualizeSuggestionAction } from "@/app/(app)/generator/actions";
import { attachSuggestionVisualization, saveOutfit, submitOutfitFeedback } from "@/app/(app)/outfits/actions";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { ChipInput } from "@/components/ui/chip-input";
import { Dialog } from "@/components/ui/dialog";
import { FieldError, Input, Label } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { GeneratorRequest } from "@/lib/ai/outfit-generator";
import type { GeneratedOutfit } from "@/lib/outfits/generator";
import { MODEL_TYPES, type ModelType } from "@/lib/outfits/visualization";
import { COLOR_NAMES, FORMALITY, OCCASION_SUGGESTIONS, SLOTS, STYLES } from "@/lib/wardrobe/vocabulary";
import { cn, randomId } from "@/lib/utils";
import { type CollagePiece, OutfitCollage } from "./outfit-collage";
import type { EditorItem } from "./outfit-editor";

type ModelImage = { status: "pending" | "ready" | "error"; path?: string; url?: string | null; error?: string; attached?: boolean };
type Suggestion = GeneratedOutfit & {
  key: string;
  pinned: string[];
  swap: string[];
  savedId?: string;
  feedback?: "like" | "dislike";
  busy?: boolean;
  error?: string;
  model?: ModelImage;
  view?: "model" | "collage";
};

export function Generator({
  items, aiAvailable, initialFixed, imageAiAvailable, imageCostUsd,
}: {
  items: EditorItem[];
  aiAvailable: boolean;
  initialFixed: string[];
  imageAiAvailable: boolean;
  imageCostUsd: number;
}) {
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const [prompt, setPrompt] = useState("");
  const [occasion, setOccasion] = useState<string[]>([]);
  const [temperature, setTemperature] = useState("");
  const [weather, setWeather] = useState("");
  const [styles, setStyles] = useState<string[]>([]);
  const [formality, setFormality] = useState("");
  const [preferColors, setPreferColors] = useState<string[]>([]);
  const [avoidColors, setAvoidColors] = useState<string[]>([]);
  const [fixed, setFixed] = useState<string[]>(initialFixed.filter((id) => byId.has(id)));
  const [excluded, setExcluded] = useState<string[]>([]);
  const [count, setCount] = useState("3");
  const [picker, setPicker] = useState<null | "fixed" | "excluded">(null);
  const [results, setResults] = useState<Suggestion[]>([]);
  const [notes, setNotes] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [showModel, setShowModel] = useState(imageAiAvailable);
  const [modelType, setModelType] = useState<ModelType>("male");
  // Vorläufige Model-Bilder ungespeicherter Vorschläge (zum Aufräumen beim Verlassen)
  const tempPaths = useRef(new Set<string>());

  useEffect(() => {
    const paths = tempPaths.current;
    const flush = () => {
      if (paths.size) void discardSuggestionImages([...paths]);
      paths.clear();
    };
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, []);

  function discardModels(list: Suggestion[]) {
    const paths = list.map((x) => x.model?.path).filter((p): p is string => Boolean(p) && tempPaths.current.has(p!));
    paths.forEach((p) => tempPaths.current.delete(p));
    if (paths.length) void discardSuggestionImages(paths);
  }

  /** Model-Bild für einen Vorschlag erzeugen (läuft parallel, blockiert die Oberfläche nicht). */
  async function renderModel(key: string, outfitItems: Suggestion["items"]) {
    setResults((cur) => cur.map((x) => (x.key === key ? { ...x, model: { status: "pending" }, view: "model" } : x)));
    const r = await visualizeSuggestionAction({ items: outfitItems, modelType });
    if (r.ok) tempPaths.current.add(r.path);
    setResults((cur) => {
      const exists = cur.some((x) => x.key === key);
      if (!exists && r.ok) {
        // Vorschlag wurde inzwischen ersetzt → Bild sofort verwerfen
        tempPaths.current.delete(r.path);
        void discardSuggestionImages([r.path]);
      }
      return cur.map((x) =>
        x.key === key ? { ...x, model: r.ok ? { status: "ready", path: r.path, url: r.url } : { status: "error", error: r.error }, view: r.ok ? "model" : "collage" } : x,
      );
    });
  }

  function baseRequest(): GeneratorRequest {
    const t = temperature.trim() === "" ? null : Math.round(Number(temperature));
    return {
      prompt: prompt.trim() || null,
      occasion: occasion[0] ?? null,
      temperatureC: t != null && Number.isFinite(t) ? t : null,
      weather: (weather || null) as GeneratorRequest["weather"],
      styles: styles as GeneratorRequest["styles"],
      formality: formality ? Number(formality) : null,
      preferColors,
      avoidColors,
      fixedItemIds: fixed,
      excludedItemIds: excluded,
      count: Number(count),
    };
  }

  const toSuggestions = (outfits: GeneratedOutfit[]) =>
    outfits.map((o) => ({ ...o, key: randomId(), pinned: [], swap: [] }) satisfies Suggestion);

  function generate() {
    setError(null);
    setNotes(null);
    start(async () => {
      const r = await generateOutfitsAction(baseRequest());
      if (!r.ok) {
        setError(r.error);
        return;
      }
      if (r.data.blocked) {
        setError(r.data.blocked);
        setResults([]);
        return;
      }
      discardModels(results.filter((x) => !x.savedId));
      const next = toSuggestions(r.data.outfits);
      setResults(next);
      setNotes(r.data.notes ?? (r.data.outfits.length === 0 ? "Es konnten keine passenden Outfits gebildet werden." : null));
      if (showModel && imageAiAvailable) next.forEach((x) => void renderModel(x.key, x.items));
    });
  }

  const update = (key: string, patch: Partial<Suggestion>) => setResults((cur) => cur.map((s) => (s.key === key ? { ...s, ...patch } : s)));

  /** Einzelnes Outfit neu erzeugen: fixierte Teile behalten, markierte Teile austauschen. */
  function regenerate(s: Suggestion) {
    update(s.key, { busy: true, error: undefined });
    start(async () => {
      const base = baseRequest();
      const keep = [...new Set([...fixed, ...s.pinned])];
      const swapOut = [...new Set([...excluded, ...s.swap])].filter((id) => !keep.includes(id));
      const r = await generateOutfitsAction({ ...base, fixedItemIds: keep, excludedItemIds: swapOut, count: 1 });
      if (!r.ok || r.data.blocked || r.data.outfits.length === 0) {
        update(s.key, { busy: false, error: !r.ok ? r.error : (r.data.blocked ?? r.data.notes ?? "Kein alternatives Outfit gefunden.") });
        return;
      }
      const [next] = toSuggestions(r.data.outfits);
      discardModels([s]);
      setResults((cur) => cur.map((x) => (x.key === s.key ? { ...next, pinned: s.pinned.filter((p) => next.items.some((i) => i.itemId === p)) } : x)));
      if (showModel && imageAiAvailable) void renderModel(next.key, next.items);
    });
  }

  function save(s: Suggestion) {
    update(s.key, { busy: true, error: undefined });
    start(async () => {
      const r = await saveOutfit({
        name: s.name,
        items: s.items,
        rationale: s.rationale,
        formality: s.formality,
        // Vorgegebener Anlass hat Vorrang, sonst der von der KI vorgeschlagene
        occasions: occasion.length ? occasion : s.occasion ? [s.occasion] : [],
        styles: styles as never,
        source: "generator",
        aiMeta: { stylingTips: s.stylingTips, optionalPurchaseHint: s.optionalPurchaseHint, request: prompt.trim() || null },
      });
      if (!r.ok) {
        update(s.key, { busy: false, error: r.error });
        return;
      }
      // Fertiges Model-Bild mit dem Outfit speichern
      const current = results.find((x) => x.key === s.key)?.model;
      if (current?.status === "ready" && current.path && tempPaths.current.has(current.path)) {
        const a = await attachSuggestionVisualization(r.data.id, current.path, modelType);
        if (a.ok) tempPaths.current.delete(current.path);
      }
      update(s.key, { busy: false, savedId: r.data.id });
    });
  }

  function feedback(s: Suggestion, reaction: "like" | "dislike") {
    update(s.key, { feedback: reaction });
    start(async () => {
      const r = await submitOutfitFeedback({ outfitId: s.savedId ?? null, itemIds: s.items.map((i) => i.itemId), reaction });
      if (!r.ok) update(s.key, { feedback: undefined, error: r.error });
    });
  }

  const toggleIn = (list: string[], set: (v: string[]) => void, v: string) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  return (
    <div className="grid gap-12 xl:grid-cols-[minmax(0,4fr)_minmax(0,7fr)]">
      <section aria-label="Kriterien" className="space-y-6">
        {!aiAvailable && (
          <div className="rounded-(--radius-card) border border-line bg-sunken p-4 text-sm leading-relaxed text-ink-soft">
            Der Generator benötigt die Claude API. Trage dazu <code className="text-xs">ANTHROPIC_API_KEY</code> in die Umgebungsvariablen
            ein (siehe Einrichtung). Bis dahin kannst du Outfits im <Link href="/outfits/new" className="underline underline-offset-2">Editor</Link> selbst zusammenstellen.
          </div>
        )}
        <div>
          <Label htmlFor="gen-prompt">Was hast du vor?</Label>
          <Textarea
            id="gen-prompt"
            rows={3}
            maxLength={500}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="z. B. Abendessen im Restaurant, eher elegant, aber nicht zu steif"
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="gen-occasion">Anlass</Label>
            <ChipInput id="gen-occasion" value={occasion} onChange={(v) => setOccasion(v.slice(-1))} suggestions={OCCASION_SUGGESTIONS} max={1} placeholder="z. B. Büro" />
          </div>
          <div>
            <Label htmlFor="gen-formality">Formalität</Label>
            <Select id="gen-formality" value={formality} onChange={(e) => setFormality(e.target.value)}>
              <option value="">Egal</option>
              {Object.entries(FORMALITY).map(([k, l]) => <option key={k} value={k}>{k} · {l}</option>)}
            </Select>
          </div>
          <div>
            <Label htmlFor="gen-temp">Temperatur (°C)</Label>
            <Input id="gen-temp" type="number" inputMode="numeric" min={-30} max={45} value={temperature} onChange={(e) => setTemperature(e.target.value)} placeholder="z. B. 12" />
          </div>
          <div>
            <Label htmlFor="gen-weather">Wetter</Label>
            <Select id="gen-weather" value={weather} onChange={(e) => setWeather(e.target.value)}>
              <option value="">Keine Angabe</option>
              <option value="dry">Trocken</option>
              <option value="rain">Regen</option>
              <option value="snow">Schnee</option>
              <option value="wind">Windig</option>
            </Select>
          </div>
        </div>
        <fieldset>
          <legend className="mb-2 text-xs font-medium tracking-wide text-ink-soft">Stilrichtung</legend>
          <div className="flex flex-wrap gap-2">
            {Object.entries(STYLES).map(([k, l]) => (
              <Chip key={k} selected={styles.includes(k)} onClick={() => toggleIn(styles, setStyles, k)}>{l}</Chip>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="gen-colors">Bevorzugte Farben</Label>
            <ChipInput id="gen-colors" value={preferColors} onChange={setPreferColors} suggestions={COLOR_NAMES} max={6} />
          </div>
          <div>
            <Label htmlFor="gen-avoid">Farben vermeiden</Label>
            <ChipInput id="gen-avoid" value={avoidColors} onChange={setAvoidColors} suggestions={COLOR_NAMES} max={6} />
          </div>
        </div>
        <ItemSelection label="Muss enthalten sein" ids={fixed} byId={byId} onAdd={() => setPicker("fixed")} onRemove={(id) => setFixed(fixed.filter((x) => x !== id))} />
        <ItemSelection label="Nicht verwenden" ids={excluded} byId={byId} onAdd={() => setPicker("excluded")} onRemove={(id) => setExcluded(excluded.filter((x) => x !== id))} />
        {imageAiAvailable && (
          <fieldset className="rounded-(--radius-card) border border-line p-4">
            <legend className="sr-only">Model-Bilder</legend>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-sm text-ink">
                <input type="checkbox" checked={showModel} onChange={(e) => setShowModel(e.target.checked)} className="h-4 w-4 accent-current" />
                Direkt am Model zeigen
              </label>
              <div role="radiogroup" aria-label="Model" className={cn("flex rounded-full border border-line p-0.5", !showModel && "opacity-40")}>
                {(Object.entries(MODEL_TYPES) as [ModelType, string][]).map(([k, l]) => (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={modelType === k}
                    disabled={!showModel}
                    onClick={() => setModelType(k)}
                    className={cn("h-7 rounded-full px-3 text-xs", modelType === k ? "bg-ink text-on-ink" : "text-ink-soft hover:text-ink")}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>
            <p className="mt-2 text-xs text-muted">
              {showModel
                ? `Jeder Vorschlag wird von einem KI-Model getragen (Google Gemini): ca. ${(imageCostUsd * Number(count)).toLocaleString("de-DE", { maximumFractionDigits: 2, minimumFractionDigits: 2 })} USD zusätzlich für ${count} ${count === "1" ? "Vorschlag" : "Vorschläge"}.`
                : "Ohne Model-Bilder werden nur Collagen gezeigt (keine zusätzlichen Kosten)."}
            </p>
          </fieldset>
        )}
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-32">
            <Label htmlFor="gen-count">Vorschläge</Label>
            <Select id="gen-count" value={count} onChange={(e) => setCount(e.target.value)}>
              {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
            </Select>
          </div>
          <Button size="lg" onClick={generate} disabled={!aiAvailable || pending || items.length === 0}>
            <Sparkles aria-hidden className="h-4 w-4" strokeWidth={1.5} />
            {pending && results.every((r) => !r.busy) ? "Outfits werden erstellt …" : "Outfits generieren"}
          </Button>
        </div>
        <p className="text-xs leading-relaxed text-muted">
          Es werden nur verfügbare Teile aus deinem Kleiderschrank verwendet; jeder Vorschlag wird vor der Anzeige geprüft (Teile existieren,
          Oberteil, Hose und Schuhe vorhanden). Eine Anfrage kostet ca. 0,03–0,08 USD und zählt zum KI-Kostenlimit.
        </p>
        <FieldError>{error}</FieldError>
      </section>

      <section aria-label="Vorschläge" aria-live="polite" aria-busy={pending}>
        {notes && <p className="mb-6 rounded-(--radius-card) border border-line bg-sunken p-4 text-sm text-ink-soft">{notes}</p>}
        {results.length === 0 ? (
          <div className="flex min-h-64 items-center justify-center rounded-(--radius-card) border border-dashed border-line-strong p-8 text-center">
            <p className="max-w-sm text-sm leading-relaxed text-muted">
              {pending ? "Die KI stellt Outfits aus deinem Kleiderschrank zusammen …" : "Beschreibe den Anlass oder wähle Kriterien – die Vorschläge erscheinen hier."}
            </p>
          </div>
        ) : (
          <ul className="space-y-12">
            {results.map((s) => (
              <li key={s.key} className={cn("grid gap-6 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]", s.busy && "opacity-60")}>
                <SuggestionVisual
                  suggestion={s}
                  pieces={s.items.map((i) => ({ itemId: i.itemId, slot: i.slot, name: byId.get(i.itemId)?.name ?? "Teil", imageUrl: byId.get(i.itemId)?.imageUrl ?? null }))}
                  onView={(view) => update(s.key, { view })}
                  onRetry={imageAiAvailable ? () => void renderModel(s.key, s.items) : undefined}
                  canRender={imageAiAvailable}
                  cost={imageCostUsd}
                />
                <div className="space-y-4">
                  <div>
                    <h3 className="font-display text-2xl leading-tight text-ink">{s.name}</h3>
                    {(s.formality || (!occasion.length && s.occasion)) && (
                      <p className="mt-1 text-xs text-muted">
                        {[!occasion.length && s.occasion ? `Anlass: ${s.occasion}` : null, s.formality ? `Formalität ${s.formality} · ${FORMALITY[s.formality as keyof typeof FORMALITY]}` : null].filter(Boolean).join(" · ")}
                      </p>
                    )}
                  </div>
                  <p className="text-[15px] leading-relaxed text-ink-soft">{s.rationale}</p>
                  {s.stylingTips.length > 0 && (
                    <ul className="list-disc space-y-1 pl-5 text-sm text-ink-soft">
                      {s.stylingTips.map((t) => <li key={t}>{t}</li>)}
                    </ul>
                  )}
                  {s.optionalPurchaseHint && (
                    <p className="text-sm text-muted">
                      <span className="font-medium text-ink-soft">Optional, nicht im Schrank:</span> {s.optionalPurchaseHint}
                    </p>
                  )}
                  <ul className="divide-y divide-line rounded-(--radius-card) border border-line">
                    {s.items.map((i) => {
                      const it = byId.get(i.itemId);
                      const pinned = s.pinned.includes(i.itemId) || fixed.includes(i.itemId);
                      const swap = s.swap.includes(i.itemId);
                      return (
                        <li key={i.itemId} className="flex items-center gap-2 px-3 py-1.5 text-sm">
                          <span className="w-24 shrink-0 text-xs text-muted">{SLOTS[i.slot]}</span>
                          <Link href={`/wardrobe/${i.itemId}`} className={cn("min-w-0 flex-1 truncate hover:underline", swap && "text-muted line-through")}>
                            {it?.name ?? "Teil"}
                          </Link>
                          <button
                            type="button"
                            aria-pressed={pinned}
                            disabled={fixed.includes(i.itemId) || s.busy}
                            onClick={() => update(s.key, { pinned: pinned ? s.pinned.filter((p) => p !== i.itemId) : [...s.pinned, i.itemId], swap: s.swap.filter((p) => p !== i.itemId) })}
                            aria-label={`${it?.name ?? "Teil"} ${pinned ? "lösen" : "fixieren"}`}
                            title={pinned ? "Fixiert – bleibt beim Neu-Generieren" : "Fixieren"}
                            className={cn("flex h-8 w-8 items-center justify-center rounded-full hover:bg-sunken", pinned ? "text-ink" : "text-muted")}
                          >
                            {pinned ? <Lock aria-hidden className="h-4 w-4" strokeWidth={1.5} /> : <LockOpen aria-hidden className="h-4 w-4" strokeWidth={1.5} />}
                          </button>
                          <button
                            type="button"
                            aria-pressed={swap}
                            disabled={pinned || s.busy}
                            onClick={() => update(s.key, { swap: swap ? s.swap.filter((p) => p !== i.itemId) : [...s.swap, i.itemId] })}
                            aria-label={`${it?.name ?? "Teil"} ${swap ? "behalten" : "austauschen"}`}
                            title="Beim Neu-Generieren austauschen"
                            className={cn("flex h-8 w-8 items-center justify-center rounded-full hover:bg-sunken", swap ? "text-ink" : "text-muted")}
                          >
                            <Repeat aria-hidden className="h-4 w-4" strokeWidth={1.5} />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  <div className="flex flex-wrap items-center gap-2">
                    {s.savedId ? (
                      <Link href={`/outfits/${s.savedId}`} className="inline-flex h-10 items-center rounded-sm border border-ink px-4 text-sm text-ink">Gespeichert · Ansehen</Link>
                    ) : (
                      <Button onClick={() => save(s)} disabled={s.busy || pending}>Speichern</Button>
                    )}
                    <Button variant="secondary" onClick={() => regenerate(s)} disabled={s.busy || pending || !aiAvailable}>
                      <RefreshCw aria-hidden className="h-4 w-4" strokeWidth={1.5} />
                      {s.swap.length ? "Markierte tauschen" : "Neu generieren"}
                    </Button>
                    <span className="ml-auto flex gap-1">
                      <button type="button" aria-pressed={s.feedback === "like"} aria-label="Gefällt mir" disabled={Boolean(s.feedback)} onClick={() => feedback(s, "like")} className={cn("flex h-9 w-9 items-center justify-center rounded-full hover:bg-sunken", s.feedback === "like" ? "text-ink" : "text-muted")}>
                        <ThumbsUp aria-hidden className={cn("h-4 w-4", s.feedback === "like" && "fill-ink")} strokeWidth={1.5} />
                      </button>
                      <button type="button" aria-pressed={s.feedback === "dislike"} aria-label="Gefällt mir nicht" disabled={Boolean(s.feedback)} onClick={() => feedback(s, "dislike")} className={cn("flex h-9 w-9 items-center justify-center rounded-full hover:bg-sunken", s.feedback === "dislike" ? "text-ink" : "text-muted")}>
                        <ThumbsDown aria-hidden className={cn("h-4 w-4", s.feedback === "dislike" && "fill-ink")} strokeWidth={1.5} />
                      </button>
                    </span>
                  </div>
                  {s.feedback && <p className="text-xs text-muted">Danke – fließt in künftige Vorschläge ein.</p>}
                  <FieldError>{s.error}</FieldError>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ItemPickerDialog
        open={picker !== null}
        title={picker === "fixed" ? "Teile, die enthalten sein sollen" : "Teile, die nicht verwendet werden sollen"}
        items={items}
        selected={picker === "fixed" ? fixed : excluded}
        disabled={picker === "fixed" ? excluded : fixed}
        max={picker === "fixed" ? 6 : 60}
        onClose={() => setPicker(null)}
        onChange={(ids) => (picker === "fixed" ? setFixed(ids) : setExcluded(ids))}
      />
    </div>
  );
}

function ItemSelection({ label, ids, byId, onAdd, onRemove }: { label: string; ids: string[]; byId: Map<string, EditorItem>; onAdd: () => void; onRemove: (id: string) => void }) {
  return (
    <div>
      <p className="mb-2 text-xs font-medium tracking-wide text-ink-soft">{label}</p>
      <div className="flex flex-wrap gap-2">
        {ids.map((id) => (
          <span key={id} className="inline-flex h-8 items-center gap-1 rounded-full border border-line bg-surface pr-1 pl-3 text-[13px] text-ink">
            {byId.get(id)?.name ?? "Teil"}
            <button type="button" onClick={() => onRemove(id)} aria-label={`${byId.get(id)?.name ?? "Teil"} entfernen`} className="flex h-6 w-6 items-center justify-center rounded-full text-muted hover:bg-sunken hover:text-ink">
              <X aria-hidden className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
          </span>
        ))}
        <Button variant="ghost" size="sm" onClick={onAdd}>
          <Plus aria-hidden className="h-3.5 w-3.5" strokeWidth={1.5} /> Teil wählen
        </Button>
      </div>
    </div>
  );
}

function ItemPickerDialog({
  open, title, items, selected, disabled, max, onClose, onChange,
}: {
  open: boolean;
  title: string;
  items: EditorItem[];
  selected: string[];
  disabled: string[];
  max: number;
  onClose: () => void;
  onChange: (ids: string[]) => void;
}) {
  const [q, setQ] = useState("");
  const visible = items.filter((i) => !q.trim() || [i.name, i.brand, i.primary_color, i.categoryLabel].some((v) => v?.toLowerCase().includes(q.trim().toLowerCase())));
  return (
    <Dialog open={open} onClose={onClose} variant="sheet" title={title} footer={<Button onClick={onClose}>Fertig</Button>}>
      <Input aria-label="Teile durchsuchen" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Suchen …" className="mb-4" />
      <ul className="grid grid-cols-3 gap-2">
        {visible.map((i) => {
          const on = selected.includes(i.id);
          const off = disabled.includes(i.id) || (!on && selected.length >= max);
          return (
            <li key={i.id}>
              <button
                type="button"
                aria-pressed={on}
                disabled={off}
                onClick={() => onChange(on ? selected.filter((x) => x !== i.id) : [...selected, i.id])}
                className={cn("block w-full overflow-hidden rounded-sm border bg-sunken text-left disabled:opacity-40", on ? "border-ink" : "border-transparent")}
              >
                <div className="aspect-[4/5]">
                  {i.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={i.imageUrl} alt="" loading="lazy" className="h-full w-full object-contain p-1" />
                  ) : (
                    <span className="flex h-full items-center justify-center p-2 text-center text-[11px] text-muted">{i.name}</span>
                  )}
                </div>
              </button>
              <p className="mt-1 truncate text-[11px] text-ink-soft">{i.name}</p>
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}

/** Model-Bild (falls vorhanden) bzw. Collage eines Vorschlags, mit Umschalter. */
function SuggestionVisual({
  suggestion, pieces, onView, onRetry, canRender, cost,
}: {
  suggestion: Suggestion;
  pieces: CollagePiece[];
  onView: (v: "model" | "collage") => void;
  onRetry?: () => void;
  canRender: boolean;
  cost: number;
}) {
  const m = suggestion.model;
  const view = m?.status === "ready" && suggestion.view !== "collage" ? "model" : "collage";
  return (
    <div className="space-y-2">
      <div className="relative">
        {view === "model" && m?.url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={m.url} alt={`KI-Model trägt „${suggestion.name}“`} className="aspect-[3/4] w-full rounded-(--radius-card) border border-line bg-sunken object-cover" />
        ) : (
          <OutfitCollage pieces={pieces} />
        )}
        {m?.status === "pending" && (
          <div className="absolute inset-0 flex items-end justify-center rounded-(--radius-card) bg-surface/60 p-4 backdrop-blur-[1px]">
            <p className="animate-pulse rounded-full bg-surface px-3 py-1 text-xs text-ink-soft">Model wird eingekleidet …</p>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        {m?.status === "ready" && (
          <div role="tablist" aria-label="Ansicht" className="flex rounded-full border border-line p-0.5">
            {(["model", "collage"] as const).map((v) => (
              <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => onView(v)} className={cn("h-6 rounded-full px-2.5", view === v ? "bg-ink text-on-ink" : "hover:text-ink")}>
                {v === "model" ? "Am Model" : "Collage"}
              </button>
            ))}
          </div>
        )}
        {m?.status === "ready" && view === "model" && <span>KI-generiert – kann vom Original abweichen</span>}
        {m?.status === "error" && <span className="text-danger">{m.error}</span>}
        {canRender && onRetry && (!m || m.status === "error") && (
          <button type="button" onClick={onRetry} className="underline underline-offset-2 hover:text-ink">
            Am Model zeigen (ca. {cost.toLocaleString("de-DE", { maximumFractionDigits: 3 })} USD)
          </button>
        )}
      </div>
    </div>
  );
}
