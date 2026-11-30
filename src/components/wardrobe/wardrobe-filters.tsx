"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Search, SlidersHorizontal, Sparkles, X } from "lucide-react";
import { interpretSearchQuery } from "@/app/(app)/wardrobe/actions";
import type { CategoryNode } from "@/lib/db/categories";
import type { Facets } from "@/lib/db/wardrobe";
import { activeFilterCount, serializeFilters, SORTS, type SortKey, type WardrobeFilters } from "@/lib/wardrobe/filters";
import { COLORS, FORMALITY, SEASON_KEYS, SEASONS, STATUS_KEYS, STATUSES, STYLE_KEYS, STYLES } from "@/lib/wardrobe/vocabulary";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";

type ListKey = "brand" | "color" | "material" | "fit" | "size" | "pattern" | "style" | "season" | "occasion" | "status" | "tag";

function useFilterNavigation(filters: WardrobeFilters) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();
  const apply = (next: Partial<WardrobeFilters>) => {
    const qs = serializeFilters({ ...filters, ...next }).toString();
    start(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  };
  return { apply, pending };
}

function toggleIn<T extends string>(list: T[], v: T): T[] {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}

/** Such- und Sortierleiste inkl. KI-Suche in natürlicher Sprache. */
export function WardrobeToolbar({
  filters,
  facets,
  categories,
  tags,
  aiAvailable,
}: {
  filters: WardrobeFilters;
  facets: Facets;
  categories: CategoryNode[];
  tags: { id: string; name: string }[];
  aiAvailable: boolean;
}) {
  const { apply, pending } = useFilterNavigation(filters);
  const router = useRouter();
  const [q, setQ] = useState(filters.q ?? "");
  const [sheet, setSheet] = useState(false);
  const [ai, setAi] = useState<{ explanation: string; notApplied: string | null } | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiPending, startAi] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const count = activeFilterCount(filters);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  function onSearch(value: string) {
    setQ(value);
    setAi(null);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => apply({ q: value.trim() || undefined }), 350);
  }

  function runAi() {
    setAiError(null);
    startAi(async () => {
      const r = await interpretSearchQuery(q);
      if (!r.ok) {
        setAiError(r.error);
        return;
      }
      setAi({ explanation: r.explanation, notApplied: r.notApplied });
      const params = new URLSearchParams(r.query);
      setQ(params.get("q") ?? "");
      router.replace(r.query ? `/wardrobe?${r.query}` : "/wardrobe", { scroll: false });
    });
  }

  return (
    <div className="mb-6 space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <form
          role="search"
          className="relative flex-1"
          onSubmit={(e) => {
            e.preventDefault();
            if (aiAvailable && q.trim().split(/\s+/).length >= 3) runAi();
            else apply({ q: q.trim() || undefined });
          }}
        >
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" strokeWidth={1.5} />
          <Input
            type="search"
            aria-label="Kleiderschrank durchsuchen"
            placeholder={aiAvailable ? "Suchen – oder fragen: „dunkelblaue Hosen für das Büro“" : "Name, Marke, Farbe, Material …"}
            value={q}
            onChange={(e) => onSearch(e.target.value)}
            className="pr-28 pl-9"
          />
          {aiAvailable && (
            <button
              type="button"
              onClick={runAi}
              disabled={aiPending || q.trim().length < 3}
              title="Suchanfrage von der KI in Filter übersetzen lassen"
              className="absolute top-1/2 right-1.5 flex h-8 -translate-y-1/2 items-center gap-1.5 rounded-sm px-2.5 text-xs font-medium text-ink hover:bg-sunken disabled:opacity-40"
            >
              <Sparkles aria-hidden className="h-3.5 w-3.5" strokeWidth={1.5} />
              {aiPending ? "Denkt …" : "KI-Suche"}
            </button>
          )}
        </form>
        <div className="flex items-center gap-2">
          <Select aria-label="Sortierung" className="min-w-0 flex-1 sm:w-60" value={filters.sort} onChange={(e) => apply({ sort: e.target.value as SortKey })}>
            {Object.entries(SORTS).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </Select>
          <Button variant="secondary" className="h-11 xl:hidden" onClick={() => setSheet(true)} aria-label={`Filter${count ? ` (${count} aktiv)` : ""}`}>
            <SlidersHorizontal aria-hidden className="h-4 w-4" strokeWidth={1.5} />
            Filter{count ? ` · ${count}` : ""}
          </Button>
        </div>
      </div>

      {aiError && <p role="alert" className="text-sm text-danger">{aiError}</p>}
      {ai && (
        <div role="status" className="flex items-start gap-3 rounded-sm border border-line bg-surface px-4 py-3 text-sm">
          <Sparkles aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-taupe" strokeWidth={1.5} />
          <div className="flex-1">
            <p className="text-ink">{ai.explanation}</p>
            {ai.notApplied && <p className="mt-1 text-muted">Nicht als Filter abbildbar: {ai.notApplied} (Kombinationen prüft der Outfit-Generator ab Phase 3.)</p>}
          </div>
          <button type="button" aria-label="Hinweis schließen" onClick={() => setAi(null)} className="text-muted hover:text-ink">
            <X aria-hidden className="h-4 w-4" />
          </button>
        </div>
      )}

      <ActiveFilterChips filters={filters} categories={categories} tags={tags} apply={apply} />
      {pending && <div aria-hidden className="h-px w-full animate-pulse bg-taupe/50" />}

      <Dialog open={sheet} onClose={() => setSheet(false)} title="Filter" variant="sheet" footer={<Button onClick={() => setSheet(false)}>Fertig</Button>}>
        <FilterPanel filters={filters} facets={facets} categories={categories} tags={tags} />
      </Dialog>
    </div>
  );
}

function ActiveFilterChips({
  filters,
  categories,
  tags,
  apply,
}: {
  filters: WardrobeFilters;
  categories: CategoryNode[];
  tags: { id: string; name: string }[];
  apply: (n: Partial<WardrobeFilters>) => void;
}) {
  const chips: { label: string; remove: () => void }[] = [];
  const cat = categories.find((c) => c.id === filters.category);
  if (cat) chips.push({ label: cat.name, remove: () => apply({ category: undefined, subcategory: undefined }) });
  const sub = cat?.children.find((c) => c.id === filters.subcategory);
  if (sub) chips.push({ label: sub.name, remove: () => apply({ subcategory: undefined }) });
  const lists: [ListKey, (v: string) => string][] = [
    ["brand", (v) => v], ["color", (v) => v], ["material", (v) => v], ["fit", (v) => v], ["size", (v) => `Größe ${v}`],
    ["pattern", (v) => v], ["style", (v) => STYLES[v as keyof typeof STYLES] ?? v], ["season", (v) => SEASONS[v as keyof typeof SEASONS] ?? v],
    ["occasion", (v) => v], ["status", (v) => STATUSES[v as keyof typeof STATUSES] ?? v], ["tag", (v) => `#${tags.find((t) => t.id === v)?.name ?? "Tag"}`],
  ];
  for (const [k, label] of lists) {
    for (const v of filters[k] as string[]) chips.push({ label: label(v), remove: () => apply({ [k]: (filters[k] as string[]).filter((x) => x !== v) }) });
  }
  if (filters.favorite) chips.push({ label: "Favoriten", remove: () => apply({ favorite: undefined }) });
  if (filters.temp !== undefined) chips.push({ label: `geeignet bei ${filters.temp} °C`, remove: () => apply({ temp: undefined }) });
  if (filters.formalityMin !== undefined || filters.formalityMax !== undefined)
    chips.push({ label: `Formalität ${filters.formalityMin ?? 1}–${filters.formalityMax ?? 5}`, remove: () => apply({ formalityMin: undefined, formalityMax: undefined }) });
  if (filters.priceMin !== undefined || filters.priceMax !== undefined)
    chips.push({ label: `Preis ${filters.priceMin ?? 0}–${filters.priceMax ?? "∞"} €`, remove: () => apply({ priceMin: undefined, priceMax: undefined }) });

  if (!chips.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {chips.map((c) => (
        <button key={c.label} type="button" onClick={c.remove} className="inline-flex h-7 items-center gap-1.5 rounded-full bg-sunken pr-2 pl-3 text-[12.5px] text-ink hover:bg-line" aria-label={`Filter ${c.label} entfernen`}>
          {c.label}
          <X aria-hidden className="h-3 w-3 text-muted" />
        </button>
      ))}
      <button
        type="button"
        onClick={() => apply({ category: undefined, subcategory: undefined, brand: [], color: [], material: [], fit: [], size: [], pattern: [], style: [], season: [], occasion: [], status: [], tag: [], favorite: undefined, temp: undefined, formalityMin: undefined, formalityMax: undefined, priceMin: undefined, priceMax: undefined })}
        className="ml-1 text-xs text-muted underline-offset-4 hover:text-ink hover:underline"
      >
        Alle zurücksetzen
      </button>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-b border-line py-5 first:pt-0 last:border-0">
      <h3 className="eyebrow mb-3">{title}</h3>
      {children}
    </section>
  );
}

function FacetChips({ values, selected, onToggle, swatches, limit = 14 }: { values: { value: string; count: number }[] | undefined; selected: string[]; onToggle: (v: string) => void; swatches?: boolean; limit?: number }) {
  const [all, setAll] = useState(false);
  if (!values?.length) return <p className="text-sm text-muted">Noch keine Werte vorhanden.</p>;
  const shown = all ? values : values.slice(0, limit);
  return (
    <div className="flex flex-wrap gap-1.5">
      {shown.map((v) => (
        <Chip key={v.value} selected={selected.includes(v.value)} onClick={() => onToggle(v.value)} swatch={swatches ? COLORS[v.value] : undefined}>
          {v.value} <span className={cn("text-[11px]", selected.includes(v.value) ? "text-on-ink/70" : "text-muted")}>{v.count}</span>
        </Chip>
      ))}
      {values.length > limit && (
        <button type="button" onClick={() => setAll((a) => !a)} className="h-8 px-2 text-xs text-muted underline underline-offset-4">
          {all ? "Weniger" : `Alle ${values.length}`}
        </button>
      )}
    </div>
  );
}

/** Vollständige Filterliste – auf großen Bildschirmen dauerhaft sichtbar, sonst im Sheet. */
export function FilterPanel({ filters, facets, categories, tags }: { filters: WardrobeFilters; facets: Facets; categories: CategoryNode[]; tags: { id: string; name: string }[] }) {
  const { apply } = useFilterNavigation(filters);
  const parent = categories.find((c) => c.id === filters.category);
  const toggle = (k: ListKey, v: string) => apply({ [k]: toggleIn(filters[k] as string[], v) });
  const num = (v: string) => (v === "" ? undefined : Number(v));

  return (
    <div className="text-sm">
      <Section title="Kategorie">
        <Select aria-label="Kategorie" value={filters.category ?? ""} onChange={(e) => apply({ category: e.target.value || undefined, subcategory: undefined })}>
          <option value="">Alle Kategorien</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
        {parent && parent.children.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {parent.children.map((c) => (
              <Chip key={c.id} selected={filters.subcategory === c.id} onClick={() => apply({ subcategory: filters.subcategory === c.id ? undefined : c.id })}>
                {c.name}
              </Chip>
            ))}
          </div>
        )}
      </Section>
      <Section title="Farbe"><FacetChips values={facets.colors} selected={filters.color} onToggle={(v) => toggle("color", v)} swatches /></Section>
      <Section title="Marke"><FacetChips values={facets.brands} selected={filters.brand} onToggle={(v) => toggle("brand", v)} /></Section>
      <Section title="Stil">
        <div className="flex flex-wrap gap-1.5">
          {STYLE_KEYS.map((s) => <Chip key={s} selected={filters.style.includes(s)} onClick={() => toggle("style", s)}>{STYLES[s]}</Chip>)}
        </div>
      </Section>
      <Section title="Jahreszeit">
        <div className="flex flex-wrap gap-1.5">
          {SEASON_KEYS.map((s) => <Chip key={s} selected={filters.season.includes(s)} onClick={() => toggle("season", s)}>{SEASONS[s]}</Chip>)}
        </div>
      </Section>
      <Section title="Temperatur">
        <Label htmlFor="flt-temp">Geeignet bei (°C)</Label>
        <Input id="flt-temp" type="number" inputMode="numeric" min={-40} max={50} defaultValue={filters.temp ?? ""} key={`t${filters.temp}`} onBlur={(e) => apply({ temp: num(e.target.value) })} onKeyDown={(e) => e.key === "Enter" && apply({ temp: num(e.currentTarget.value) })} />
      </Section>
      <Section title="Anlass"><FacetChips values={facets.occasions} selected={filters.occasion} onToggle={(v) => toggle("occasion", v)} /></Section>
      <Section title="Formalität">
        <div className="flex items-center gap-2">
          <Select aria-label="Formalität von" value={filters.formalityMin ?? ""} onChange={(e) => apply({ formalityMin: num(e.target.value) })}>
            <option value="">von</option>
            {Object.entries(FORMALITY).map(([k, l]) => <option key={k} value={k}>{k} · {l}</option>)}
          </Select>
          <Select aria-label="Formalität bis" value={filters.formalityMax ?? ""} onChange={(e) => apply({ formalityMax: num(e.target.value) })}>
            <option value="">bis</option>
            {Object.entries(FORMALITY).map(([k, l]) => <option key={k} value={k}>{k} · {l}</option>)}
          </Select>
        </div>
      </Section>
      <Section title="Material"><FacetChips values={facets.materials} selected={filters.material} onToggle={(v) => toggle("material", v)} /></Section>
      <Section title="Passform"><FacetChips values={facets.fits} selected={filters.fit} onToggle={(v) => toggle("fit", v)} /></Section>
      <Section title="Größe"><FacetChips values={facets.sizes} selected={filters.size} onToggle={(v) => toggle("size", v)} /></Section>
      <Section title="Muster"><FacetChips values={facets.patterns} selected={filters.pattern} onToggle={(v) => toggle("pattern", v)} /></Section>
      <Section title="Verfügbarkeit">
        <div className="flex flex-wrap gap-1.5">
          {STATUS_KEYS.map((s) => <Chip key={s} selected={filters.status.includes(s)} onClick={() => toggle("status", s)}>{STATUSES[s]}</Chip>)}
        </div>
        <p className="mt-2 text-xs text-muted">Ohne Auswahl werden alle nicht archivierten Teile gezeigt.</p>
      </Section>
      <Section title="Kaufpreis (€)">
        <div className="flex items-center gap-2">
          <Input aria-label="Preis ab" type="number" inputMode="decimal" min={0} placeholder="ab" defaultValue={filters.priceMin ?? ""} key={`pmin${filters.priceMin}`} onBlur={(e) => apply({ priceMin: num(e.target.value) })} />
          <Input aria-label="Preis bis" type="number" inputMode="decimal" min={0} placeholder="bis" defaultValue={filters.priceMax ?? ""} key={`pmax${filters.priceMax}`} onBlur={(e) => apply({ priceMax: num(e.target.value) })} />
        </div>
      </Section>
      <Section title="Weitere">
        <Chip selected={Boolean(filters.favorite)} onClick={() => apply({ favorite: filters.favorite ? undefined : true })}>Nur Favoriten</Chip>
        {tags.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {tags.map((t) => <Chip key={t.id} selected={filters.tag.includes(t.id)} onClick={() => toggle("tag", t.id)}>#{t.name}</Chip>)}
          </div>
        )}
      </Section>
    </div>
  );
}
