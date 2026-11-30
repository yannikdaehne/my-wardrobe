"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import type { CategoryNode } from "@/lib/db/categories";
import type { Confidence, ItemFieldsInput } from "@/lib/wardrobe/schema";
import {
  COLOR_NAMES, COLORS, CONDITIONS, FITS, FORMALITY, MATERIAL_SUGGESTIONS, OCCASION_SUGGESTIONS, PATTERNS,
  SEASON_KEYS, SEASONS, STATUS_KEYS, STATUSES, STYLE_KEYS, STYLES,
} from "@/lib/wardrobe/vocabulary";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { ChipInput } from "@/components/ui/chip-input";
import { FieldError, Input, Label } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export type ItemFormValues = {
  name: string;
  brand: string;
  model: string;
  category_id: string;
  subcategory_id: string;
  primary_color: string;
  secondary_colors: string[];
  color_shade: string;
  pattern: string;
  materials: string[];
  fit: string;
  cut: string;
  size: string;
  styles: string[];
  formality: number | null;
  occasions: string[];
  seasons: string[];
  temp_min_c: string;
  temp_max_c: string;
  purchase_price: string;
  currency: string;
  purchase_date: string;
  retailer: string;
  product_url: string;
  description: string;
  notes: string;
  care_instructions: string;
  condition: string;
  status: string;
  is_favorite: boolean;
  tags: string[];
};

type Nullable<T> = { [K in keyof T]?: T[K] | null };

/** Wandelt Datenbank-/Entwurfswerte in Formularwerte (leere Strings statt null). */
export function toFormValues(v: Nullable<Record<string, unknown>> & { tags?: string[] | null }): ItemFormValues {
  const s = (x: unknown) => (x == null ? "" : String(x));
  const a = (x: unknown) => (Array.isArray(x) ? (x as string[]) : []);
  return {
    name: s(v.name),
    brand: s(v.brand),
    model: s(v.model),
    category_id: s(v.category_id),
    subcategory_id: s(v.subcategory_id),
    primary_color: s(v.primary_color),
    secondary_colors: a(v.secondary_colors),
    color_shade: s(v.color_shade),
    pattern: s(v.pattern),
    materials: a(v.materials),
    fit: s(v.fit),
    cut: s(v.cut),
    size: s(v.size),
    styles: a(v.styles),
    formality: typeof v.formality === "number" ? v.formality : null,
    occasions: a(v.occasions),
    seasons: a(v.seasons),
    temp_min_c: s(v.temp_min_c),
    temp_max_c: s(v.temp_max_c),
    purchase_price: s(v.purchase_price),
    currency: s(v.currency) || "EUR",
    purchase_date: s(v.purchase_date),
    retailer: s(v.retailer),
    product_url: s(v.product_url),
    description: s(v.description),
    notes: s(v.notes),
    care_instructions: s(v.care_instructions),
    condition: s(v.condition),
    status: s(v.status) || "available",
    is_favorite: Boolean(v.is_favorite),
    tags: a(v.tags),
  };
}

/** Formularwerte → Eingabe für die serverseitige Validierung (leer = null). */
export function toItemInput(v: ItemFormValues): ItemFieldsInput {
  const n = (x: string) => (x.trim() === "" ? null : x.trim());
  return {
    ...v,
    brand: n(v.brand),
    model: n(v.model),
    category_id: n(v.category_id),
    subcategory_id: n(v.subcategory_id),
    primary_color: n(v.primary_color),
    color_shade: n(v.color_shade),
    pattern: n(v.pattern),
    fit: n(v.fit),
    cut: n(v.cut),
    size: n(v.size),
    styles: v.styles as ItemFieldsInput["styles"],
    seasons: v.seasons as ItemFieldsInput["seasons"],
    temp_min_c: n(v.temp_min_c),
    temp_max_c: n(v.temp_max_c),
    purchase_price: n(v.purchase_price),
    purchase_date: n(v.purchase_date),
    retailer: n(v.retailer),
    product_url: n(v.product_url),
    description: n(v.description),
    notes: n(v.notes),
    care_instructions: n(v.care_instructions),
    condition: (n(v.condition) as ItemFieldsInput["condition"]) ?? null,
    status: v.status as ItemFieldsInput["status"],
  };
}

const CONFIDENCE_KEY: Partial<Record<keyof ItemFormValues, string>> = {
  name: "name",
  brand: "brand",
  category_id: "category",
  primary_color: "primary_color",
  pattern: "pattern",
  materials: "materials",
  fit: "fit",
  styles: "styles",
  formality: "formality",
  seasons: "seasons",
  temp_min_c: "temperature",
};

function ConfidenceHint({ level }: { level?: Confidence }) {
  if (!level || level === "confirmed") return null;
  return (
    <span
      className={cn(
        "ml-2 rounded-full px-1.5 py-px text-[10px] font-normal tracking-wide",
        level === "guess" ? "bg-sand/40 text-ink-soft" : "bg-sunken text-muted",
      )}
      title={level === "guess" ? "Von der KI vermutet – bitte prüfen" : "Von der KI erkannt, aber nicht bestätigt"}
    >
      {level === "guess" ? "vermutet" : "erkannt"}
    </span>
  );
}

export type ItemFormSuggestions = { brands?: string[]; materials?: string[]; occasions?: string[]; tags?: string[]; sizes?: string[] };

export function ItemForm({
  initial,
  categories,
  suggestions = {},
  confidence = {},
  onSubmit,
  submitLabel = "Speichern",
  secondaryAction,
  serverErrors,
  compact = false,
  idPrefix = "item",
  onValuesChange,
}: {
  initial: ItemFormValues;
  categories: CategoryNode[];
  suggestions?: ItemFormSuggestions;
  confidence?: Record<string, Confidence>;
  onSubmit: (values: ItemFormValues) => Promise<{ ok: boolean; error?: string; fieldErrors?: Record<string, string> } | void>;
  submitLabel?: string;
  secondaryAction?: React.ReactNode;
  serverErrors?: Record<string, string>;
  compact?: boolean;
  idPrefix?: string;
  /** Meldet jede Änderung (z. B. für „Alle speichern“ im Stapelimport). */
  onValuesChange?: (values: ItemFormValues) => void;
}) {
  const [v, setV] = useState<ItemFormValues>(initial);
  const report = useRef(onValuesChange);
  useEffect(() => {
    report.current = onValuesChange;
  });
  useEffect(() => {
    report.current?.(v);
  }, [v]);
  const [errors, setErrors] = useState<Record<string, string>>(serverErrors ?? {});
  const [formError, setFormError] = useState<string | null>(null);
  const [showMore, setShowMore] = useState(!compact);
  const [pending, startTransition] = useTransition();

  const set = <K extends keyof ItemFormValues>(k: K, value: ItemFormValues[K]) => setV((prev) => ({ ...prev, [k]: value }));
  const conf = (k: keyof ItemFormValues) => {
    const key = CONFIDENCE_KEY[k];
    return key ? confidence[key] : undefined;
  };
  const fid = (k: string) => `${idPrefix}-${k}`;

  const parent = useMemo(() => categories.find((c) => c.id === v.category_id), [categories, v.category_id]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!v.name.trim()) {
      setErrors({ name: "Bitte einen Namen angeben." });
      return;
    }
    startTransition(async () => {
      const res = await onSubmit(v);
      if (res && !res.ok) {
        setErrors(res.fieldErrors ?? {});
        setFormError(res.error ?? "Speichern fehlgeschlagen.");
      }
    });
  }

  const field = (k: keyof ItemFormValues, label: string, input: React.ReactNode, hint?: string) => (
    <div>
      <Label htmlFor={fid(k)}>
        {label}
        <ConfidenceHint level={conf(k)} />
      </Label>
      {input}
      {hint && !errors[k] && <p className="mt-1 text-xs text-muted">{hint}</p>}
      <FieldError>{errors[k]}</FieldError>
    </div>
  );

  return (
    <form onSubmit={submit} noValidate className="space-y-8">
      {/* Basis */}
      <fieldset className="grid gap-5 md:grid-cols-2">
        <legend className="eyebrow mb-4">Grunddaten</legend>
        <div className="md:col-span-2">
          {field("name", "Bezeichnung", <Input id={fid("name")} value={v.name} maxLength={200} required onChange={(e) => set("name", e.target.value)} aria-invalid={Boolean(errors.name) || undefined} />)}
        </div>
        {field(
          "brand",
          "Marke",
          <>
            <Input id={fid("brand")} list={fid("brand-list")} value={v.brand} maxLength={120} onChange={(e) => set("brand", e.target.value)} />
            <datalist id={fid("brand-list")}>{suggestions.brands?.map((b) => <option key={b} value={b} />)}</datalist>
          </>,
        )}
        {field("model", "Modell / Artikelnummer", <Input id={fid("model")} value={v.model} maxLength={120} onChange={(e) => set("model", e.target.value)} />)}
        {field(
          "category_id",
          "Kategorie",
          <Select
            id={fid("category_id")}
            value={v.category_id}
            onChange={(e) => setV((p) => ({ ...p, category_id: e.target.value, subcategory_id: "" }))}
            aria-invalid={Boolean(errors.category_id) || undefined}
          >
            <option value="">– Keine –</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>,
        )}
        {field(
          "subcategory_id",
          "Unterkategorie",
          <Select id={fid("subcategory_id")} value={v.subcategory_id} disabled={!parent?.children.length} onChange={(e) => set("subcategory_id", e.target.value)}>
            <option value="">– Keine –</option>
            {parent?.children.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>,
        )}
        {field(
          "primary_color",
          "Hauptfarbe",
          <div className="flex items-center gap-2">
            <span
              aria-hidden
              className="h-11 w-11 shrink-0 rounded-sm border border-line"
              style={{ background: v.primary_color ? (COLORS[v.primary_color] ?? "transparent") : "transparent" }}
            />
            <Select id={fid("primary_color")} className="flex-1" value={v.primary_color} onChange={(e) => set("primary_color", e.target.value)}>
              <option value="">– Unbekannt –</option>
              {COLOR_NAMES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
              {v.primary_color && !COLOR_NAMES.includes(v.primary_color) && <option value={v.primary_color}>{v.primary_color}</option>}
            </Select>
          </div>,
        )}
        {field("color_shade", "Farbton", <Input id={fid("color_shade")} value={v.color_shade} maxLength={60} placeholder="z. B. Mitternachtsblau" onChange={(e) => set("color_shade", e.target.value)} />)}
      </fieldset>

      {/* Stil */}
      <fieldset className="space-y-5">
        <legend className="eyebrow mb-4">Stil und Einsatz</legend>
        <div>
          <p className="mb-2 text-xs font-medium tracking-wide text-ink-soft">
            Stilrichtungen
            <ConfidenceHint level={conf("styles")} />
          </p>
          <div className="flex flex-wrap gap-1.5">
            {STYLE_KEYS.map((s) => (
              <Chip key={s} selected={v.styles.includes(s)} onClick={() => set("styles", v.styles.includes(s) ? v.styles.filter((x) => x !== s) : [...v.styles, s])}>
                {STYLES[s]}
              </Chip>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-2 text-xs font-medium tracking-wide text-ink-soft">
            Formalität
            <ConfidenceHint level={conf("formality")} />
          </p>
          <div role="radiogroup" aria-label="Formalität" className="flex flex-wrap gap-1.5">
            {([1, 2, 3, 4, 5] as const).map((f) => (
              <Chip key={f} role="radio" aria-pressed={undefined} aria-checked={v.formality === f} selected={v.formality === f} onClick={() => set("formality", v.formality === f ? null : f)}>
                {f} · {FORMALITY[f]}
              </Chip>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-2 text-xs font-medium tracking-wide text-ink-soft">
            Jahreszeiten
            <ConfidenceHint level={conf("seasons")} />
          </p>
          <div className="flex flex-wrap gap-1.5">
            {SEASON_KEYS.map((s) => (
              <Chip key={s} selected={v.seasons.includes(s)} onClick={() => set("seasons", v.seasons.includes(s) ? v.seasons.filter((x) => x !== s) : [...v.seasons, s])}>
                {SEASONS[s]}
              </Chip>
            ))}
          </div>
        </div>
        <div className="grid gap-5 md:grid-cols-2">
          <div>
            <Label htmlFor={fid("occasions")}>Anlässe</Label>
            <ChipInput id={fid("occasions")} value={v.occasions} onChange={(x) => set("occasions", x)} suggestions={[...new Set([...(suggestions.occasions ?? []), ...OCCASION_SUGGESTIONS])]} placeholder="z. B. Büro, Restaurant" />
          </div>
          <div>
            <Label htmlFor={fid("temp_min_c")}>
              Temperaturbereich (°C)
              <ConfidenceHint level={conf("temp_min_c")} />
            </Label>
            <div className="flex items-center gap-2">
              <Input id={fid("temp_min_c")} aria-label="Mindesttemperatur" type="number" inputMode="numeric" min={-40} max={50} value={v.temp_min_c} placeholder="von" onChange={(e) => set("temp_min_c", e.target.value)} />
              <span className="text-muted">–</span>
              <Input aria-label="Höchsttemperatur" type="number" inputMode="numeric" min={-40} max={50} value={v.temp_max_c} placeholder="bis" onChange={(e) => set("temp_max_c", e.target.value)} aria-invalid={Boolean(errors.temp_max_c) || undefined} />
            </div>
            <FieldError>{errors.temp_max_c}</FieldError>
          </div>
        </div>
      </fieldset>

      {!showMore && (
        <button type="button" onClick={() => setShowMore(true)} className="text-sm text-ink underline underline-offset-4">
          Weitere Angaben (Material, Passform, Kauf, Notizen …)
        </button>
      )}

      {showMore && (
        <>
          <fieldset className="grid gap-5 md:grid-cols-2">
            <legend className="eyebrow mb-4">Material und Passform</legend>
            <div className="md:col-span-2">
              <Label htmlFor={fid("materials")}>
                Materialien
                <ConfidenceHint level={conf("materials")} />
              </Label>
              <ChipInput id={fid("materials")} value={v.materials} onChange={(x) => set("materials", x)} suggestions={[...new Set([...(suggestions.materials ?? []), ...MATERIAL_SUGGESTIONS])]} placeholder="z. B. Baumwolle" max={8} />
            </div>
            <div className="md:col-span-2">
              <Label htmlFor={fid("secondary_colors")}>Weitere Farben</Label>
              <ChipInput id={fid("secondary_colors")} value={v.secondary_colors} onChange={(x) => set("secondary_colors", x)} suggestions={COLOR_NAMES} max={8} />
            </div>
            {field(
              "pattern",
              "Muster",
              <>
                <Input id={fid("pattern")} list={fid("pattern-list")} value={v.pattern} maxLength={60} onChange={(e) => set("pattern", e.target.value)} />
                <datalist id={fid("pattern-list")}>{PATTERNS.map((p) => <option key={p} value={p} />)}</datalist>
              </>,
            )}
            {field(
              "fit",
              "Passform",
              <>
                <Input id={fid("fit")} list={fid("fit-list")} value={v.fit} maxLength={60} onChange={(e) => set("fit", e.target.value)} />
                <datalist id={fid("fit-list")}>{FITS.map((p) => <option key={p} value={p} />)}</datalist>
              </>,
            )}
            {field("cut", "Schnitt", <Input id={fid("cut")} value={v.cut} maxLength={60} placeholder="z. B. Rundhals, Button-down" onChange={(e) => set("cut", e.target.value)} />)}
            {field(
              "size",
              "Größe",
              <>
                <Input id={fid("size")} list={fid("size-list")} value={v.size} maxLength={40} onChange={(e) => set("size", e.target.value)} />
                <datalist id={fid("size-list")}>{suggestions.sizes?.map((p) => <option key={p} value={p} />)}</datalist>
              </>,
            )}
            {field(
              "condition",
              "Zustand",
              <Select id={fid("condition")} value={v.condition} onChange={(e) => set("condition", e.target.value)}>
                <option value="">– Keine Angabe –</option>
                {Object.entries(CONDITIONS).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </Select>,
            )}
            {field(
              "status",
              "Verfügbarkeit",
              <Select id={fid("status")} value={v.status} onChange={(e) => set("status", e.target.value)}>
                {STATUS_KEYS.map((k) => (
                  <option key={k} value={k}>
                    {STATUSES[k]}
                  </option>
                ))}
              </Select>,
            )}
          </fieldset>

          <fieldset className="grid gap-5 md:grid-cols-2">
            <legend className="eyebrow mb-4">Kauf</legend>
            {field(
              "purchase_price",
              "Kaufpreis",
              <div className="flex gap-2">
                <Input id={fid("purchase_price")} type="number" inputMode="decimal" min={0} step="0.01" value={v.purchase_price} onChange={(e) => set("purchase_price", e.target.value)} aria-invalid={Boolean(errors.purchase_price) || undefined} />
                <Select aria-label="Währung" className="w-28" value={v.currency} onChange={(e) => set("currency", e.target.value)}>
                  {["EUR", "CHF", "GBP", "USD", "SEK", "DKK"].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>
              </div>,
              "Leer lassen, wenn unbekannt – wird nie als 0 gewertet.",
            )}
            {field("purchase_date", "Kaufdatum", <Input id={fid("purchase_date")} type="date" value={v.purchase_date} onChange={(e) => set("purchase_date", e.target.value)} />)}
            {field("retailer", "Händler", <Input id={fid("retailer")} value={v.retailer} maxLength={120} onChange={(e) => set("retailer", e.target.value)} />)}
            {field("product_url", "Produktlink", <Input id={fid("product_url")} type="url" inputMode="url" value={v.product_url} placeholder="https://" onChange={(e) => set("product_url", e.target.value)} aria-invalid={Boolean(errors.product_url) || undefined} />)}
          </fieldset>

          <fieldset className="grid gap-5">
            <legend className="eyebrow mb-4">Beschreibung und Notizen</legend>
            {field("description", "Produktbeschreibung", <Textarea id={fid("description")} value={v.description} maxLength={8000} onChange={(e) => set("description", e.target.value)} />)}
            {field("care_instructions", "Pflegehinweise", <Textarea id={fid("care_instructions")} className="min-h-16" value={v.care_instructions} maxLength={2000} onChange={(e) => set("care_instructions", e.target.value)} />)}
            {field("notes", "Persönliche Notizen", <Textarea id={fid("notes")} className="min-h-16" value={v.notes} maxLength={4000} onChange={(e) => set("notes", e.target.value)} />)}
            <div>
              <Label htmlFor={fid("tags")}>Tags</Label>
              <ChipInput id={fid("tags")} value={v.tags} onChange={(x) => set("tags", x)} suggestions={suggestions.tags} placeholder="z. B. Lieblingsteil, Geschenk" max={20} />
            </div>
            <label className="flex items-center gap-3 text-[15px] text-ink">
              <input type="checkbox" checked={v.is_favorite} onChange={(e) => set("is_favorite", e.target.checked)} className="h-4 w-4 accent-(--ink)" />
              Als Favorit markieren
            </label>
          </fieldset>
        </>
      )}

      {formError && (
        <p role="alert" className="rounded-sm border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger">
          {formError}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-6">
        {secondaryAction}
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Wird gespeichert …" : submitLabel}
        </Button>
      </div>
    </form>
  );
}
