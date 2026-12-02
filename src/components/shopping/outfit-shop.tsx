"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ExternalLink, Heart, ImageIcon, RefreshCw, Shirt, Sparkles, X } from "lucide-react";
import { addToWishlistAction, findShopProductsAction, shopOutfitAction, wishlistShopOutfitAction, type StoredOutfitShop, visualizeShopOutfitAction } from "@/app/(app)/shopping/actions";
import type { ShoppingPiece, ShoppingView } from "@/lib/db/shopping-view";
import type { ModelType } from "@/lib/outfits/visualization";
import { mainProduct, outfitPriceRange, type OutfitPieceResult, WISH_MAX } from "@/lib/shopping/outfit-shop";
import type { ShopProduct } from "@/lib/shopping/outfit-shop";
import { rejectedReasons } from "@/lib/shopping/product-page";
import { Button, buttonClasses } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ZoomableImage } from "@/components/ui/image-lightbox";
import { cn } from "@/lib/utils";
import { linkRel, PartnerNote } from "@/components/shopping/partner-note";
import { ItemPickerDialog } from "./item-picker-dialog";
import { PieceThumb } from "./piece-thumb";

const ANCHOR_SLOTS = [
  ["mid_layer", "Pullover & Strick"],
  ["top", "Oberteile"],
  ["bottom", "Hosen"],
  ["shoes", "Schuhe"],
  ["outerwear", "Jacken & Mäntel"],
  ["one_piece", "Anzüge & Kleider"],
  ["belt", "Gürtel"],
  ["accessory", "Accessoires"],
  ["other", "Sonstiges"],
] as const;
const MAX_ANCHORS = 4;

const eur = (n: number, currency = "EUR") =>
  n.toLocaleString("de-DE", {
    style: "currency",
    currency,
    maximumFractionDigits: n % 1 ? 2 : 0,
  });
const parseBudget = (s: string): number | null => {
  const n = Math.round(Number(s.replace(",", ".").replace(/[^\d.]/g, "")));
  return Number.isFinite(n) && n >= 20 ? Math.min(n, 20_000) : null;
};

type Step = "idle" | "planning" | "searching" | "imaging";

/** „Outfit zusammenstellen“: eigene Teile wählen → Outfit aus neuen Teilen am KI-Model, darunter die Produktlinks. */
export function OutfitShop({ view, initialAnchor, defaultModel }: { view: ShoppingView; initialAnchor: string | null; defaultModel: ModelType | null }) {
  const options = view.pieces.filter((p) => ANCHOR_SLOTS.some(([s]) => s === p.slot));
  const pieces = useMemo(() => new Map(view.pieces.map((p) => [p.id, p])), [view.pieces]);
  const initial = options.some((o) => o.id === initialAnchor) ? [initialAnchor!] : [];
  const [anchorIds, setAnchorIds] = useState<string[]>(initial);
  const [wish, setWish] = useState("");
  const [budgetText, setBudgetText] = useState("");
  const [result, setResult] = useState<StoredOutfitShop | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<Step>("idle");
  const [pickerOpen, setPickerOpen] = useState(false);
  // Gemerkte Produkt-Links (Einzeln oder über „Outfit auf die Wunschliste“)
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const [wishing, setWishing] = useState(false);
  const [wishMsg, setWishMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const lookupId = useRef(0);
  const busy = step !== "idle";
  const budget = parseBudget(budgetText);
  const budgetInvalid = budgetText.trim() !== "" && budget == null;
  const anchors = anchorIds.map((id) => pieces.get(id)).filter((p): p is ShoppingPiece => Boolean(p));

  // Gespeichertes Ergebnis nachsehen (kostenlos, startet keine KI)
  const lookup = useCallback((ids: string[], w: string, b: number | null) => {
    const n = ++lookupId.current;
    shopOutfitAction({
      anchorItemIds: ids,
      wish: w.trim() || null,
      budget: b,
      cacheOnly: true,
    }).then((r) => {
      if (n !== lookupId.current) return;
      if (r.ok) setResult(r.data);
    });
  }, []);

  function update(next: { ids?: string[]; budget?: number | null }) {
    const ids = next.ids ?? anchorIds;
    setAnchorIds(ids);
    setResult(null);
    setError(null);
    setWishMsg(null);
    lookup(ids, wish, next.budget !== undefined ? next.budget : budget);
  }

  // Beim Laden (auch mit ?anchor=…): gespeichertes Ergebnis für die Ausgangsauswahl anzeigen
  const initialKey = initial.join();
  useEffect(() => {
    const n = ++lookupId.current;
    shopOutfitAction({
      anchorItemIds: initialKey ? initialKey.split(",") : [],
      cacheOnly: true,
    }).then((r) => {
      if (n !== lookupId.current) return;
      if (r.ok) setResult(r.data);
    });
  }, [initialKey]);

  async function makeImage(base: StoredOutfitShop) {
    setStep("imaging");
    setError(null);
    const r = await visualizeShopOutfitAction({
      cacheKey: base.cacheKey,
    });
    setStep("idle");
    if (!r.ok) return setError(`Das Outfit steht, aber das Bild fehlt: ${r.error}`);
    setResult({
      ...base,
      imageUrl: r.data.imageUrl,
      image: {
        path: "",
        modelType: r.data.modelType,
        model: "",
        createdAt: new Date().toISOString(),
        shown: r.data.shown,
      },
    });
  }

  async function compose(fresh: boolean) {
    if (budgetInvalid) return;
    // Laufende Nachschau (gespeichertes Ergebnis?) verwerfen – der Server nimmt ohnehin ein gespeichertes, falls vorhanden
    ++lookupId.current;
    setError(null);
    setStep("planning");
    const r = await shopOutfitAction({ anchorItemIds: anchorIds, wish: wish.trim() || null,
      budget,
      fresh,
    });
    if (!r.ok || !r.data) {
      setStep("idle");
      return setError(r.ok ? "Das Outfit konnte nicht zusammengestellt werden." : r.error);
    }
    // Schritt 1 fertig: Plan sofort zeigen, dann Produkte suchen (je Teil parallel), dann das Bild
    setResult(r.data);
    setStep("searching");
    const p = await findShopProductsAction({ cacheKey: r.data.cacheKey });
    if (!p.ok) {
      setStep("idle");
      return setError(`Das Outfit steht, aber die Produktsuche ist fehlgeschlagen: ${p.error}`);
    }
    setResult(p.data);
    await makeImage(p.data);
  }

  const price = result ? outfitPriceRange(result.pieces) : null;
  const mains = result ? result.pieces.map((p, i) => mainProduct(p.products, result.image?.shown?.[i] ?? null)).filter((p): p is ShopProduct => Boolean(p)) : [];
  const allSaved = mains.length > 0 && mains.every((p) => saved.has(p.url));

  async function wishAll() {
    if (!result) return;
    setWishing(true);
    setWishMsg(null);
    const r = await wishlistShopOutfitAction({ cacheKey: result.cacheKey });
    setWishing(false);
    if (!r.ok) return setWishMsg({ ok: false, text: r.error });
    setSaved((s) => new Set([...s, ...r.data.added, ...r.data.existing]));
    const n = r.data.added.length;
    const parts = [
      n ? `${n} ${n === 1 ? "Teil" : "Teile"} auf die Wunschliste gesetzt` : "Nichts Neues hinzugefügt",
      r.data.existing.length ? `${r.data.existing.length} war${r.data.existing.length === 1 ? "" : "en"} schon drauf` : null,
      r.data.skipped ? `${r.data.skipped} ohne Produkt übersprungen` : null,
    ].filter(Boolean);
    setWishMsg({ ok: true, text: `${parts.join(" · ")}.` });
  }
  const shown = result?.image?.shown ?? [];

  return (
    <section aria-labelledby="outfit-shop-title" className="rounded-(--radius-card) border border-line bg-surface p-5 md:p-6">
      <h2 id="outfit-shop-title" className="sr-only">Outfit zusammenstellen</h2>
      <div className="space-y-3">
        {/* Gewählte eigene Teile */}
        <div className="flex flex-wrap items-center gap-2">
          {anchors.map((a) => (
            <span key={a.id} className="flex h-11 items-center gap-2 rounded-sm border border-line bg-canvas py-1 pr-1 pl-1">
              <PieceThumb piece={a} size="sm" link={false} />
              <span className="max-w-[10rem] truncate text-[13px] text-ink">{a.name}</span>
              <button
                type="button"
                disabled={busy}
                onClick={() => update({ ids: anchorIds.filter((id) => id !== a.id) })}
                aria-label={`${a.name} entfernen`}
                className="flex h-7 w-7 items-center justify-center rounded-full text-muted hover:text-ink"
              >
                <X aria-hidden className="h-3.5 w-3.5" />
              </button>
            </span>
          ))}
          {options.length > 0 ? (
            <Button variant="secondary" className="h-11" disabled={busy} onClick={() => setPickerOpen(true)}>
              <Shirt aria-hidden className="h-4 w-4" strokeWidth={1.5} />
              {anchorIds.length ? "Auswahl ändern" : "Kleidungsstück auswählen (optional)"}
            </Button>
          ) : (
            <p className="text-xs text-muted">Noch keine Teile im Kleiderschrank – der Assistent stellt ein ganz neues Outfit zusammen.</p>
          )}
        </div>

        <ItemPickerDialog open={pickerOpen} onClose={() => setPickerOpen(false)} pieces={options} selected={anchorIds} max={MAX_ANCHORS} onApply={(ids) => update({ ids })} />

        {/* Wofür ist das Outfit? Freie Beschreibung – hat Vorrang vor dem Stilprofil */}
        <div>
          <Textarea
            aria-label="Wofür soll das Outfit sein?"
            rows={2}
            maxLength={WISH_MAX}
            value={wish}
            disabled={busy}
            onChange={(e) => {
              setWish(e.target.value);
              setResult(null);
            }}
            onBlur={() => update({})}
            placeholder="Wofür soll das Outfit sein? z. B. „Hochzeit im Garten im Juni, eher locker, gern mit Leinen“ (optional)"
            className="min-h-0 resize-none text-sm"
          />
          <p className="mt-1 text-[11px] text-muted">
            Wird mit deinem Stilprofil kombiniert; widerspricht es dem Profil, gilt für dieses Outfit deine Beschreibung.
            {wish.length > WISH_MAX - 50 && ` ${WISH_MAX - wish.length} Zeichen übrig.`}
          </p>
        </div>

        {/* Budget und Start (Model: Mann/Frau kommt aus dem Stilprofil) */}
        <div className="grid grid-cols-[9rem_minmax(0,1fr)] gap-2">
          <div className="relative">
            <Input
              aria-label="Budget für die neuen Teile in Euro"
              inputMode="numeric"
              placeholder="Budget"
              value={budgetText}
              disabled={busy}
              onChange={(e) => {
                setBudgetText(e.target.value);
                setResult(null);
              }}
              onBlur={() => update({ budget })}
              className={cn("pr-7", budgetInvalid && "border-danger")}
            />
            <span aria-hidden className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted">
              €
            </span>
          </div>
          <Button onClick={() => compose(!!result)} disabled={busy || budgetInvalid || !view.aiAvailable}>
            <Sparkles aria-hidden className="h-4 w-4" strokeWidth={1.5} />
            {step === "planning" ? "Plant …" : step === "searching" ? "Sucht Produkte …" : step === "imaging" ? "Bild …" : result ? "Anderes Outfit" : anchorIds.length ? "Outfit erstellen" : "Neues Outfit erstellen"}
          </Button>
        </div>
        <p className="text-[11px] text-muted">
          {!view.aiAvailable
            ? "KI-Funktionen sind nicht verfügbar (Einstellungen)."
            : budgetInvalid
              ? "Budget bitte als Betrag ab 20 € angeben."
              : step === "planning"
                ? "Plant das Outfit – etwa 20 Sekunden, danach erscheinen die Teile."
                : step === "searching"
                  ? "Sucht passende Produkte für alle Teile und prüft jede Seite – etwa ein bis zwei Minuten (Teile ohne Treffer werden einzeln nachgesucht). Den Plan kannst du schon lesen."
                : `${anchorIds.length ? `Bis zu ${MAX_ANCHORS} eigene Teile` : "Ohne Auswahl entsteht ein ganz neues Outfit nach Stilprofil und Beschreibung"} · Budget gilt für alle neuen Teile zusammen · ca. 0,15 USD je Outfit, 7 Tage gespeichert.`}
        </p>
        {!defaultModel && (
          <p className="text-[11px] text-muted">
            Für das Model-Bild wähle im{" "}
            <Link href="/style-profile" className="underline underline-offset-4 hover:text-ink">
              Stilprofil
            </Link>{" "}
            unter „Über dich“ Herren- oder Damenmode.
          </p>
        )}
      </div>

      {error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      )}

      {result && (
        <div className="mt-5 grid gap-5 border-t border-line pt-5 md:grid-cols-[13rem_minmax(0,1fr)]">
          {/* Bild am Model */}
          <div className="mx-auto w-full max-w-[13rem]">
            <div className="aspect-[3/4] overflow-hidden rounded-sm border border-line bg-photo">
              {result.imageUrl && step !== "imaging" ? (
                <ZoomableImage src={result.imageUrl} alt={`Outfit „${result.title}“ am Model`} className="h-full" imgClassName="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center text-xs text-muted">
                  <ImageIcon aria-hidden className={cn("h-6 w-6 text-line-strong", step === "imaging" && "animate-pulse")} strokeWidth={1} />
                  {step === "imaging" ? "Bild wird erzeugt …" : "Noch kein Bild"}
                </div>
              )}
            </div>
            {step !== "imaging" && view.aiAvailable && (
              <button type="button" disabled={busy} onClick={() => makeImage(result)} className="mt-1.5 flex items-center gap-1.5 text-[11px] text-muted hover:text-ink">
                <RefreshCw aria-hidden className="h-3 w-3" /> {result.imageUrl ? "Neues Bild (ca. 0,03 USD)" : "Bild erzeugen"}
              </button>
            )}
          </div>

          {/* Beschreibung und Links */}
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h3 className="font-display text-lg text-ink">{result.title}</h3>
              {price && (
                <p className={cn("text-sm tabular-nums", result.budget != null && price.min > result.budget ? "text-danger" : "text-ink")}>
                  ab {eur(price.min)}
                  {result.budget != null && <span className="text-muted"> / Budget {eur(result.budget)}</span>}
                  {!price.complete && <span className="text-xs text-muted"> (ohne Teile ohne Preis)</span>}
                </p>
              )}
            </div>
            <p className="mt-1 text-[13px] leading-relaxed text-ink-soft">{result.idea}</p>
            {result.wish && <p className="mt-1 text-xs text-muted">Deine Beschreibung: „{result.wish}“</p>}

            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
              <Button size="sm" variant="secondary" onClick={wishAll} disabled={busy || wishing || allSaved || result.stage === "planned"}>
                <Heart aria-hidden className={cn("h-3.5 w-3.5", allSaved && "fill-current")} strokeWidth={1.5} />
                {wishing ? "Wird gemerkt …" : allSaved ? "Outfit ist auf der Wunschliste" : "Outfit auf die Wunschliste"}
              </Button>
              {wishMsg && (
                <p role={wishMsg.ok ? "status" : "alert"} className={cn("text-xs", wishMsg.ok ? "text-ink-soft" : "text-danger")}>
                  {wishMsg.text}{" "}
                  {wishMsg.ok && (
                    <Link href="/wishlist" className="underline underline-offset-4 hover:text-ink">
                      Zur Wunschliste
                    </Link>
                  )}
                </p>
              )}
            </div>

            <ul className="mt-3 divide-y divide-line border-y border-line">
              {result.pieces.map((p, i) => (
                <NewPiece
                  key={`${i}-${p.label}`}
                  piece={p}
                  shownUrl={shown[i] ?? null}
                  anchors={anchors}
                  outfitTitle={result.title}
                  view={view}
                  saved={saved}
                  onSaved={(url) => setSaved((s) => new Set(s).add(url))}
                  searching={step === "searching"}
                />
              ))}
            </ul>

            <p className="mt-2 text-[11px] leading-relaxed text-muted">
              {result.cachedAt ? `Gespeichert vom ${new Date(result.cachedAt).toLocaleDateString("de-DE", { day: "numeric", month: "long" })} – ohne neue Kosten. ` : ""}
              {(result.fromCatalog ?? 0) > 0 && `${result.fromCatalog} ${result.fromCatalog === 1 ? "Teil" : "Teile"} aus dem Sortiment unserer Partner-Shops (Preis und Größen laut Händler, täglich aktualisiert). `}
              Nur geprüfte Produktseiten, Preise laut Shop; „Prüfen“ bewertet den Kauf. Das Bild zeigt die mit „Im Bild“ markierten Produkte; Details können abweichen.
              {result.discarded > 0 && ` ${result.discarded} Treffer ohne belegten Link verworfen.`}
              {(result.rejected ?? 0) > 0 && ` ${result.rejected} Treffer aussortiert – ${rejectedReasons(result)}.`}
              {(result.dropped?.length ?? 0) > 0 && ` Nicht im Outfit, weil sich auch einzeln kein geprüftes Produkt fand: ${result.dropped!.join(", ")}.`}
            </p>
            {result.note && <p className="mt-1 text-[11px] text-muted">{result.note}</p>}
          </div>
        </div>
      )}
    </section>
  );
}

function NewPiece({
  piece,
  shownUrl,
  anchors,
  outfitTitle,
  view,
  saved,
  onSaved,
  searching = false,
}: {
  piece: OutfitPieceResult;
  shownUrl: string | null;
  anchors: ShoppingPiece[];
  outfitTitle: string;
  view: ShoppingView;
  saved: Set<string>;
  onSaved: (url: string) => void;
  searching?: boolean;
}) {
  const [showAll, setShowAll] = useState(false);
  // Hauptprodukt: das im Bild gezeigte, sonst das erste; die übrigen sind Alternativen
  const main = mainProduct(piece.products, shownUrl);
  const alternatives = piece.products.filter((p) => p !== main);
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <p className="text-sm text-ink">
          {piece.label} · {piece.color}
        </p>
        {piece.maxPrice != null && <p className="text-[11px] text-muted">bis {eur(piece.maxPrice)}</p>}
      </div>
      {piece.why && (
        <p className="mt-0.5 line-clamp-2 text-xs text-muted" title={[piece.details, piece.why].filter(Boolean).join(" – ")}>
          {piece.why}
        </p>
      )}
      {searching ? (
        <p className="mt-1.5 animate-pulse text-xs text-muted">Sucht passende Produkte …</p>
      ) : !main ? (
        <p className="mt-1.5 text-xs text-muted">
          Kein passendes Produkt gefunden
          {piece.maxPrice != null ? " in diesem Preisrahmen" : ""}.
        </p>
      ) : (
        <ul className="mt-2 space-y-1.5">
          <ProductRow product={main} inImage={main.url === shownUrl} piece={piece} anchors={anchors} outfitTitle={outfitTitle} view={view} saved={saved.has(main.url)} onSaved={onSaved} />
          {showAll && alternatives.map((p) => <ProductRow key={p.url} product={p} inImage={false} piece={piece} anchors={anchors} outfitTitle={outfitTitle} view={view} saved={saved.has(p.url)} onSaved={onSaved} />)}
        </ul>
      )}
      {alternatives.length > 0 && (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          aria-expanded={showAll}
          className="mt-1.5 text-[11px] text-muted underline-offset-4 hover:text-ink hover:underline"
        >
          {showAll ? "Alternativen ausblenden" : `${alternatives.length} ${alternatives.length === 1 ? "Alternative" : "Alternativen"} für dieses Teil`}
        </button>
      )}
    </li>
  );
}

function ProductRow({
  product: p,
  inImage,
  piece,
  anchors,
  outfitTitle,
  view,
  saved,
  onSaved,
}: {
  product: ShopProduct;
  inImage: boolean;
  piece: OutfitPieceResult;
  anchors: ShoppingPiece[];
  outfitTitle: string;
  view: ShoppingView;
  saved: boolean;
  onSaved: (url: string) => void;
}) {
  const [localState, setState] = useState<"idle" | "saving" | "saved" | string>("idle");
  const state = saved ? "saved" : localState;
  const ids = view.typeIds[piece.type];

  function save() {
    setState("saving");
    addToWishlistAction({
      name: p.name,
      brand: p.brand,
      productUrl: p.productUrl ?? p.url,
      retailer: p.retailer || p.host,
      size: null,
      price: p.price,
      currency: p.price != null ? (p.currency ?? "EUR") : "EUR",
      targetPrice: null,
      priority: 3,
      notes: `Outfit „${outfitTitle}“${anchors.length ? ` zu: ${anchors.map((a) => a.name).join(", ")}` : ""}. ${piece.why}`.slice(0, 4000),
      candidate: {
        category_id: ids?.categoryId ?? null,
        subcategory_id: ids?.subcategoryId ?? null,
        primary_color: piece.color,
        formality: null,
        seasons: [],
      },
      draft: {
        name: p.name,
        brand: p.brand,
        category_id: ids?.categoryId ?? null,
        subcategory_id: ids?.subcategoryId ?? null,
        primary_color: piece.color,
      },
      stagingId: null,
      thumbPath: p.thumbPath ?? null,
      imageUrl: p.image ?? null,
    }).then((r) => {
      setState(r.ok ? "saved" : r.error);
      if (r.ok) onSaved(p.url);
    });
  }

  return (
    <li className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-sm bg-canvas px-2.5 py-1.5">
      <div className="min-w-0 flex-1">
        <a href={p.url} target="_blank" rel={linkRel(p)} className="block truncate text-[13px] text-ink underline-offset-4 hover:underline" title={p.name}>
          {p.brand ? `${p.brand} · ` : ""}
          {p.name}
        </a>
        <p className="text-[11px] text-muted">
          {inImage && <span className="text-ink-soft">Im Bild · </span>}
          {p.host}
          {p.price != null && ` · ${eur(p.price, p.currency ?? "EUR")}`}
          <PartnerNote product={p} />
        </p>
        <StockLine product={p} />
      </div>
      <div className="flex items-center">
        {state === "saved" ? (
          <span className="flex h-8 w-8 items-center justify-center text-muted" title="Gemerkt">
            <Heart aria-label="Gemerkt" className="h-3.5 w-3.5 fill-current" />
          </span>
        ) : (
          <button
            type="button"
            onClick={save}
            disabled={state === "saving"}
            title="Auf die Wunschliste"
            aria-label={`${p.name} merken`}
            className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:text-ink"
          >
            <Heart aria-hidden className="h-3.5 w-3.5" strokeWidth={1.5} />
          </button>
        )}
        <Link href={`/shopping/check?check=${encodeURIComponent(p.productUrl ?? p.url)}`} className={cn(buttonClasses("ghost", "sm"), "h-8 px-2 text-xs")}>
          Prüfen
        </Link>
        <a href={p.url} target="_blank" rel={linkRel(p)} className={cn(buttonClasses("secondary", "sm"), "h-8 px-2.5 text-xs")}>
          Shop <ExternalLink aria-hidden className="h-3 w-3" strokeWidth={1.5} />
        </a>
      </div>
      {state !== "idle" && state !== "saving" && state !== "saved" && (
        <p role="alert" className="w-full text-xs text-danger">
          {state}
        </p>
      )}
    </li>
  );
}

/** Ergebnis der Prüfung der Produktseite – ehrlich, auch wenn nicht prüfbar. */
export function StockLine({ product: p }: { product: ShopProduct }) {
  if (!p.stock) return null;
  if (p.stock === "size_available") {
    return (
      <p className="flex items-center gap-1 text-[11px] text-success">
        <Check aria-hidden className="h-3 w-3" /> In Größe {p.wantedSize} lieferbar
      </p>
    );
  }
  if (p.stock === "available") {
    return (
      <p className="flex items-center gap-1 text-[11px] text-success">
        <Check aria-hidden className="h-3 w-3" /> Lieferbar
        <span className="text-muted">{p.wantedSize ? ` · Größe ${p.wantedSize} vom Shop nicht angegeben` : " · keine Größe im Stilprofil"}</span>
      </p>
    );
  }
  return <p className="text-[11px] text-muted">Verfügbarkeit nicht prüfbar (Shop lässt keine automatische Prüfung zu)</p>;
}
