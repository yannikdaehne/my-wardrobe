"use client";

import Link from "next/link";
import { type ComponentType, type SVGProps, useEffect, useRef, useState } from "react";
import { BriefcaseBusiness, ExternalLink, Footprints, Handbag, Heart, Jacket, Layers, Search, Shirt } from "lucide-react";
import { addToWishlistAction, searchPieceAction, type StoredPieceSearch } from "@/app/(app)/shopping/actions";
import type { ShoppingView } from "@/lib/db/shopping-view";
import { TYPE_INFO } from "@/lib/shopping/capsule";
import type { ShopProduct } from "@/lib/shopping/outfit-shop";
import { WISH_MAX } from "@/lib/shopping/outfit-shop";
import { resolvePieceType } from "@/lib/shopping/piece-finder";
import { Button, buttonClasses } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Chip } from "@/components/ui/chip";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { StockLine } from "./outfit-shop";

const eur = (n: number, currency = "EUR") => n.toLocaleString("de-DE", { style: "currency", currency, maximumFractionDigits: n % 1 ? 2 : 0 });
const parseBudget = (s: string): number | null => {
  const n = Math.round(Number(s.replace(",", ".").replace(/[^\d.]/g, "")));
  return Number.isFinite(n) && n >= 10 ? Math.min(n, 20_000) : null;
};

/** Hose im Linienstil der übrigen Symbole (lucide hat keins). */
function PantsIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M7 3h10l1 18h-4.5L12 9.5 10.5 21H6L7 3Z" />
      <path d="M7 6h10" />
    </svg>
  );
}

type Area = { key: string; label: string; icon: ComponentType<SVGProps<SVGSVGElement> & { strokeWidth?: number }>; general: string; all: string; slots: string[]; types: string[] };
const area = (key: string, label: string, icon: Area["icon"], general: string, all: string, slots: string[]): Area => ({
  key, label, icon, general, all, slots,
  types: Object.entries(TYPE_INFO).filter(([, i]) => slots.includes(i.slot)).map(([k]) => k),
});
/** Bereiche als Kacheln; die genauen Arten erscheinen als Chips. */
const AREAS: Area[] = [
  area("top", "Oberteil", Shirt, "slot:top", "Alle Oberteile", ["top"]),
  area("mid_layer", "Pullover", Layers, "slot:mid_layer", "Alle Pullover", ["mid_layer"]),
  area("bottom", "Hose", PantsIcon, "slot:bottom", "Alle Hosen", ["bottom"]),
  area("shoes", "Schuhe", Footprints, "slot:shoes", "Alle Schuhe", ["shoes"]),
  area("outerwear", "Jacke & Mantel", Jacket, "slot:outerwear", "Alle Jacken & Mäntel", ["outerwear"]),
  area("one_piece", "Anzug", BriefcaseBusiness, "slot:one_piece", "Alle Anzüge", ["one_piece"]),
  area("accessory", "Accessoire", Handbag, "slot:accessory", "Alle Accessoires", ["accessory", "belt", "bag"]),
];

/** Andere Bereiche (z. B. die Capsule) können die Suche vorbelegen: Art und Beschreibung, danach Sprung zur Suche. */
export const PIECE_FINDER_PREFILL = "piece-finder:prefill";
export function prefillPieceFinder(detail: { typeKey: string; wish: string }) {
  window.dispatchEvent(new CustomEvent(PIECE_FINDER_PREFILL, { detail }));
}

/** „Passendes Teil finden“: Art wählen, optional Beschreibung und Budget → geprüfte Produkte nach Stilprofil. */
export function PieceFinder({ view }: { view: ShoppingView }) {
  const [typeKey, setTypeKey] = useState("");
  const [wish, setWish] = useState("");
  const [budgetText, setBudgetText] = useState("");
  const [result, setResult] = useState<StoredPieceSearch | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(false);
  const [resultsOpen, setResultsOpen] = useState(false);
  const lookupId = useRef(0);
  const sectionRef = useRef<HTMLElement>(null);
  const budget = parseBudget(budgetText);
  const budgetInvalid = budgetText.trim() !== "" && budget == null;

  // Gespeichertes Ergebnis nachsehen (kostenlos, startet keine KI)
  function lookup(next: { typeKey?: string; wish?: string; budget?: number | null } = {}) {
    const t = next.typeKey ?? typeKey;
    const w = next.wish ?? wish;
    const b = next.budget !== undefined ? next.budget : budget;
    const n = ++lookupId.current;
    setResult(null);
    setError(null);
    if (!t) return;
    setChecking(true);
    searchPieceAction({ typeKey: t, wish: w.trim() || null, budget: b, cacheOnly: true }).then((r) => {
      if (n !== lookupId.current) return;
      setChecking(false);
      if (r.ok) setResult(r.data);
    });
  }

  async function search(fresh: boolean) {
    if (!typeKey || budgetInvalid) return;
    ++lookupId.current;
    setLoading(true);
    setError(null);
    const r = await searchPieceAction({ typeKey, wish: wish.trim() || null, budget, fresh });
    setLoading(false);
    if (!r.ok) return setError(r.error);
    setResult(r.data);
    // Nach Abschluss der Suche gleich das Ergebnisfenster öffnen
    if (r.data) setResultsOpen(true);
  }

  // Vorbelegung aus anderen Bereichen (Capsule → „Finden“)
  const lookupRef = useRef(lookup);
  useEffect(() => {
    lookupRef.current = lookup;
  });
  useEffect(() => {
    const onPrefill = (e: Event) => {
      const d = (e as CustomEvent<{ typeKey: string; wish: string }>).detail;
      if (!d?.typeKey || !resolvePieceType(d.typeKey)) return;
      const w = d.wish.slice(0, WISH_MAX);
      setTypeKey(d.typeKey);
      setWish(w);
      lookupRef.current({ typeKey: d.typeKey, wish: w });
      sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    };
    window.addEventListener(PIECE_FINDER_PREFILL, onPrefill);
    return () => window.removeEventListener(PIECE_FINDER_PREFILL, onPrefill);
  }, []);

  const busy = loading;
  const type = typeKey ? resolvePieceType(typeKey) : null;
  const area = type ? (AREAS.find((a) => a.slots.includes(type.slot)) ?? null) : null;

  function pickType(key: string) {
    setTypeKey(key);
    lookup({ typeKey: key });
  }

  return (
    <section ref={sectionRef} aria-labelledby="piece-finder-title" className="scroll-mt-24 rounded-(--radius-card) border border-line bg-surface p-5 md:scroll-mt-6 md:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="piece-finder-title" className="font-display text-xl text-ink">Passendes Teil finden</h2>
        <p className="text-xs text-muted">Ein bestimmtes Teil gesucht? Vorschläge nach Stilprofil, Anlass und Budget – lieferbar in deiner Größe</p>
      </div>

      <div className="mt-4 space-y-3">
        {/* Bereich als Kachel wählen, optional genauer über Chips */}
        <div>
          <p className="mb-2 text-xs text-muted">Was suchst du?</p>
          <div role="radiogroup" aria-label="Was suchst du?" className="grid grid-cols-4 gap-2 sm:grid-cols-7">
            {AREAS.map((a) => {
              const on = area?.key === a.key;
              const Icon = a.icon;
              return (
                <button
                  key={a.key}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  disabled={busy}
                  onClick={() => pickType(a.general)}
                  className={cn(
                    "flex flex-col items-center gap-1.5 rounded-sm border px-1 py-3 text-center text-[12px] leading-tight transition-colors",
                    on ? "border-ink bg-sunken/60 text-ink ring-1 ring-ink" : "border-line bg-canvas text-ink-soft hover:border-line-strong hover:text-ink",
                  )}
                >
                  <Icon aria-hidden className="h-5 w-5" strokeWidth={1.5} />
                  {a.label}
                </button>
              );
            })}
          </div>
          {area && area.types.length > 1 && (
            <div className="mt-3">
              <p className="mb-2 text-xs text-muted">Genauer (optional)</p>
              <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Genaue Art">
                <Chip selected={typeKey === area.general} disabled={busy} onClick={() => pickType(area.general)}>
                  {area.all}
                </Chip>
                {area.types.map((t) => (
                  <Chip key={t} selected={typeKey === t} disabled={busy} onClick={() => pickType(t)}>
                    {TYPE_INFO[t].label}
                  </Chip>
                ))}
              </div>
            </div>
          )}
        </div>

        <Textarea
          aria-label="Anlass oder Stil (optional)"
          rows={2}
          maxLength={WISH_MAX}
          value={wish}
          disabled={busy}
          onChange={(e) => {
            setWish(e.target.value);
            setResult(null);
          }}
          onBlur={() => lookup()}
          placeholder="Anlass oder Stil (optional), z. B. „Hochzeit im Sommer, eher elegant“ oder „bequem fürs Büro, gern Wildleder“"
          className="min-h-0 resize-none text-sm"
        />

        <div className="grid grid-cols-[9rem_minmax(0,1fr)] gap-2">
          <div className="relative">
            <Input
              aria-label="Höchstpreis in Euro"
              inputMode="numeric"
              placeholder="Budget"
              value={budgetText}
              disabled={busy}
              onChange={(e) => {
                setBudgetText(e.target.value);
                setResult(null);
              }}
              onBlur={() => lookup()}
              className={cn("pr-7", budgetInvalid && "border-danger")}
            />
            <span aria-hidden className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted">
              €
            </span>
          </div>
          <Button variant={result ? "secondary" : "primary"} onClick={() => search(!!result)} disabled={busy || checking || !typeKey || budgetInvalid || !view.aiAvailable}>
            <Search aria-hidden className="h-4 w-4" strokeWidth={1.5} />
            {loading ? "Sucht und prüft …" : result ? "Neu suchen" : "Vorschläge finden"}
          </Button>
        </div>
        <p className="text-[11px] text-muted">
          {!view.aiAvailable
            ? "KI-Funktionen sind nicht verfügbar (Einstellungen)."
            : budgetInvalid
              ? "Budget bitte als Betrag ab 10 € angeben."
              : loading
                ? "Sucht passende Produkte und prüft jede Seite auf Lieferbarkeit und deine Größe – etwa 15 Sekunden."
                : "Beschreibung hat Vorrang vor dem Stilprofil · Budget = Höchstpreis · ca. 0,05 USD je Suche, 7 Tage gespeichert."}
        </p>
      </div>

      {error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      )}

      {result && type && (
        <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-line pt-4">
          {result.products.length > 0 && (
            <div className="flex -space-x-2" aria-hidden>
              {result.products.slice(0, 5).map((p) => (
                <span key={p.url} className="h-12 w-10 overflow-hidden rounded-sm border border-line bg-white">
                  {p.thumbUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.thumbUrl} alt="" className="h-full w-full object-contain" />
                  ) : (
                    <span className="flex h-full items-center justify-center">
                      <Shirt className="h-4 w-4 text-line-strong" strokeWidth={1} />
                    </span>
                  )}
                </span>
              ))}
            </div>
          )}
          <p className="min-w-0 flex-1 text-sm text-ink-soft">
            {result.products.length ? `${result.products.length} ${result.products.length === 1 ? "Vorschlag" : "Vorschläge"}` : "Keine passenden Vorschläge"}: {result.typeLabel}
            {result.wish ? ` – „${result.wish}“` : ""}
          </p>
          <Button size="sm" variant="secondary" onClick={() => setResultsOpen(true)}>
            Ergebnisse ansehen
          </Button>
        </div>
      )}

      {result && type && (
        <Dialog
          open={resultsOpen}
          onClose={() => setResultsOpen(false)}
          size="xl"
          title={`${result.products.length ? `${result.products.length} ${result.products.length === 1 ? "Vorschlag" : "Vorschläge"}` : "Keine passenden Vorschläge"}: ${result.typeLabel}`}
          description={[result.wish ? `„${result.wish}“` : null, result.budget != null ? `bis ${eur(result.budget)}` : null, result.wantedSize ? `Größe ${result.wantedSize}` : null]
            .filter(Boolean)
            .join(" · ") || undefined}
          footer={
            <p className="w-full text-left text-[11px] leading-relaxed text-muted">
              {result.cachedAt ? `Gespeichert vom ${new Date(result.cachedAt).toLocaleDateString("de-DE", { day: "numeric", month: "long" })} – ohne neue Kosten. ` : ""}
              {result.searches} Suchen; Preise laut Websuche, ungeprüft.
              {result.rejected > 0 && ` ${result.rejected} Treffer aussortiert (über Budget, ausverkauft, Seite weg oder nicht in deiner Größe).`}
              {result.discarded > 0 && ` ${result.discarded} ohne belegten Link verworfen.`}
              {!result.wantedSize && type.slot !== "accessory" && type.slot !== "belt" && type.slot !== "bag" && (
                <>
                  {" "}
                  Für die Größenprüfung trage deine Größe im{" "}
                  <Link href="/style-profile" className="underline underline-offset-4 hover:text-ink">
                    Stilprofil
                  </Link>{" "}
                  ein.
                </>
              )}
            </p>
          }
        >
          {result.products.length > 0 ? (
            <ul className="grid grid-cols-2 gap-x-3 gap-y-6 md:grid-cols-3 md:gap-x-4">
              {result.products.map((p) => (
                <ProductCard key={p.url} product={p} typeKey={result.typeKey} wish={result.wish} view={view} onLeave={() => setResultsOpen(false)} />
              ))}
            </ul>
          ) : (
            <p className="py-8 text-center text-sm text-muted">{result.note ?? "Versuche es mit einer anderen Beschreibung oder einem höheren Budget."}</p>
          )}
        </Dialog>
      )}
    </section>
  );
}

function ProductCard({
  product: p,
  typeKey,
  wish,
  view,
  onLeave,
}: {
  product: ShopProduct;
  typeKey: string;
  wish: string | null;
  view: ShoppingView;
  onLeave: () => void;
}) {
  const [state, setState] = useState<"idle" | "saving" | "saved" | string>("idle");
  const type = resolvePieceType(typeKey);
  const ids = type ? (view.typeIds[type.typeSlug ?? ""] ?? view.typeIds[type.category]) : undefined;

  function save() {
    setState("saving");
    addToWishlistAction({
      name: p.name,
      brand: p.brand,
      productUrl: p.url,
      retailer: p.retailer || p.host,
      size: p.wantedSize ?? null,
      price: p.price,
      currency: p.price != null ? (p.currency ?? "EUR") : "EUR",
      targetPrice: null,
      priority: 3,
      notes: `Gesucht: ${type?.label ?? "Teil"}${wish ? ` – „${wish}“` : ""}. ${p.reason}`.slice(0, 4000),
      candidate: { category_id: ids?.categoryId ?? null, subcategory_id: ids?.subcategoryId ?? null, primary_color: null, formality: null, seasons: [] },
      draft: { name: p.name, brand: p.brand, category_id: ids?.categoryId ?? null, subcategory_id: ids?.subcategoryId ?? null },
      stagingId: null,
      thumbPath: p.thumbPath ?? null,
      imageUrl: p.image ?? null,
    }).then((r) => setState(r.ok ? "saved" : r.error));
  }

  return (
    <li className="flex flex-col">
      <a href={p.url} target="_blank" rel="noopener noreferrer nofollow" className="group block" aria-label={`${p.name} im Shop öffnen`}>
        <div className="aspect-[4/5] overflow-hidden rounded-(--radius-card) border border-line bg-white">
          {p.thumbUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.thumbUrl} alt={p.name} loading="lazy" className="h-full w-full object-contain p-2 transition-transform duration-500 group-hover:scale-[1.03]" />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-2 bg-photo text-center text-[11px] text-muted">
              <Shirt aria-hidden className="h-8 w-8 text-line-strong" strokeWidth={1} />
              Kein Bild verfügbar
            </div>
          )}
        </div>
      </a>
      <div className="mt-2.5 flex-1 space-y-0.5">
        {p.brand && <p className="eyebrow truncate">{p.brand}</p>}
        <a href={p.url} target="_blank" rel="noopener noreferrer nofollow" className="line-clamp-2 text-sm leading-snug text-ink underline-offset-4 hover:underline" title={p.name}>
          {p.name}
        </a>
        <p className="text-xs text-muted">
          {p.price != null ? <span className="text-ink tabular-nums">{eur(p.price, p.currency ?? "EUR")}</span> : "Preis unbekannt"} · {p.host}
        </p>
        <StockLine product={p} />
        {p.reason && <p className="line-clamp-3 pt-0.5 text-xs leading-relaxed text-ink-soft">{p.reason}</p>}
      </div>
      <div className="mt-2 flex items-center gap-1">
        {state === "saved" ? (
          <span className="flex h-8 items-center gap-1.5 px-2 text-xs text-muted">
            <Heart aria-hidden className="h-3.5 w-3.5 fill-current" /> Gemerkt
          </span>
        ) : (
          <Button size="sm" variant="ghost" onClick={save} disabled={state === "saving"} aria-label={`${p.name} merken`}>
            <Heart aria-hidden className="h-3.5 w-3.5" strokeWidth={1.5} /> Merken
          </Button>
        )}
        <Link href={`/shopping?check=${encodeURIComponent(p.url)}`} onClick={onLeave} className={cn(buttonClasses("ghost", "sm"), "h-8 px-2 text-xs")}>
          Prüfen
        </Link>
        <a href={p.url} target="_blank" rel="noopener noreferrer nofollow" className={cn(buttonClasses("secondary", "sm"), "ml-auto h-8 px-2.5 text-xs")}>
          Shop <ExternalLink aria-hidden className="h-3 w-3" strokeWidth={1.5} />
        </a>
      </div>
      {state !== "idle" && state !== "saving" && state !== "saved" && (
        <p role="alert" className="mt-1 text-xs text-danger">
          {state}
        </p>
      )}
    </li>
  );
}
