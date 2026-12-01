"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Bookmark, Heart, Link2, Loader2 } from "lucide-react";
import { addToWishlistAction, assessCandidateAction } from "@/app/(app)/shopping/actions";
import type { AssessmentView } from "@/lib/db/shopping";
import type { CategoryNode } from "@/lib/db/categories";
import { extractUrls } from "@/lib/import/url";
import { PRIORITIES } from "@/lib/shopping/schema";
import type { CandidateInput } from "@/lib/shopping/schema";
import { type ApiError, discardStaging, importUrl } from "@/lib/wardrobe/client-api";
import type { ImportResult } from "@/lib/wardrobe/import-service";
import { COLOR_NAMES, FORMALITY, SEASON_KEYS, SEASONS, type SeasonKey } from "@/lib/wardrobe/vocabulary";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { FieldError, Input, Label } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { AssessmentPanel } from "./assessment-panel";

type Loaded = { url: string; result: ImportResult };

function candidateFrom(r: ImportResult): CandidateInput {
  const f = r.draft.fields;
  return {
    category_id: f.category_id,
    subcategory_id: f.subcategory_id,
    primary_color: f.primary_color,
    formality: f.formality,
    seasons: (f.seasons ?? []).filter((s): s is SeasonKey => (SEASON_KEYS as string[]).includes(s)),
  };
}

const parseMoney = (v: string) => {
  const n = Number(v.replace(",", "."));
  return v.trim() === "" || !Number.isFinite(n) || n < 0 ? null : Math.round(n * 100) / 100;
};

/** Kaufberatung per Produktlink: Daten übernehmen, Kompatibilität berechnen, ggf. auf die Wunschliste. */
export function PurchaseAdvisor({
  categories, aiAvailable, budgetLeft = null, embedded = false, hideTitle = false,
}: { categories: CategoryNode[]; aiAvailable: boolean; budgetLeft?: number | null; /** Ohne eigenen Rahmen und Titel (in einem einklappbaren Bereich) */ embedded?: boolean; /** Mit Rahmen, aber ohne Titel (eigene Seite mit Seitentitel) */ hideTitle?: boolean }) {
  const [link, setLink] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ message: string; bookmarklet?: boolean } | null>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [cand, setCand] = useState<CandidateInput | null>(null);
  const [assessment, setAssessment] = useState<AssessmentView | null>(null);
  const [assessError, setAssessError] = useState<string | null>(null);
  const [priority, setPriority] = useState(3);
  const [targetPrice, setTargetPrice] = useState("");
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  // Zwischengespeicherte Bilder beim Verlassen verwerfen (außer dem übernommenen)
  const stagedRef = useRef<string[]>([]);
  useEffect(() => {
    const cleanup = () => discardStaging(stagedRef.current);
    window.addEventListener("pagehide", cleanup);
    return () => {
      window.removeEventListener("pagehide", cleanup);
      cleanup();
    };
  }, []);

  function assess(c: CandidateInput) {
    setCand(c);
    setAssessError(null);
    start(async () => {
      const r = await assessCandidateAction(c);
      if (r.ok) setAssessment(r.data);
      else setAssessError(r.error);
    });
  }

  // Aus der Produktsuche: /shopping/check?check=<url> prüft den Treffer direkt (auch bei Navigation innerhalb der Seite)
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const checkParam = searchParams.get("check");
  const topRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!checkParam) return;
    router.replace(pathname, { scroll: false });
    const url = extractUrls(checkParam)[0];
    if (url) {
      queueMicrotask(() => setLink(url));
      // Eingeklappten Bereich öffnen, damit das Ergebnis sichtbar ist
      const details = topRef.current?.closest("details");
      if (details) details.open = true;
      topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      void check(url);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur wenn sich der Parameter ändert
  }, [checkParam]);

  async function check(preset?: string) {
    const url = preset ?? extractUrls(link)[0];
    if (!url) return;
    discardStaging(stagedRef.current);
    stagedRef.current = [];
    setLoading(true);
    setError(null);
    setLoaded(null);
    setAssessment(null);
    setSaved(false);
    setSaveError(null);
    try {
      const result = await importUrl(url, "shopping");
      stagedRef.current = result.staged.map((s) => s.stagingId);
      setLoaded({ url, result });
      setTargetPrice("");
      assess(candidateFrom(result));
    } catch (e) {
      const err = e as Error & ApiError;
      setError({ message: err.message, bookmarklet: err.suggestBookmarklet });
    } finally {
      setLoading(false);
    }
  }

  function save() {
    if (!loaded || !cand) return;
    const f = loaded.result.draft.fields;
    const primary = loaded.result.staged[0]?.stagingId ?? null;
    setSaveError(null);
    start(async () => {
      const r = await addToWishlistAction({
        name: f.name || "Unbenanntes Teil",
        brand: f.brand,
        productUrl: f.product_url ?? loaded.url,
        retailer: f.retailer,
        size: null,
        price: f.purchase_price,
        currency: f.currency || "EUR",
        targetPrice: parseMoney(targetPrice),
        priority,
        notes: null,
        candidate: cand,
        draft: f as unknown as Record<string, unknown>,
        stagingId: primary,
      });
      if (!r.ok) {
        setSaveError(r.error);
        return;
      }
      // Das Hauptbild gehört jetzt zur Wunschliste, die übrigen werden verworfen
      discardStaging(stagedRef.current.filter((id) => id !== primary));
      stagedRef.current = [];
      setSaved(true);
    });
  }

  const parent = categories.find((c) => c.id === cand?.category_id);
  const f = loaded?.result.draft.fields;
  const image = loaded?.result.staged[0]?.displayUrl ?? null;

  return (
    <div ref={topRef} className={cn("scroll-mt-20", embedded ? "space-y-5" : "space-y-8")}>
      <section className={embedded ? "" : "rounded-(--radius-card) border border-line bg-surface p-6 md:p-8"}>
        {!embedded && !hideTitle && (
          <div className="mb-4 flex items-center gap-3">
            <Link2 aria-hidden className="h-5 w-5 text-taupe" strokeWidth={1.25} />
            <h2 className="font-display text-2xl">Lohnt sich dieser Kauf?</h2>
          </div>
        )}
        {hideTitle ? (
          <p className="mb-4 max-w-2xl text-sm leading-relaxed text-muted">
            Die App zählt, wie viele Outfits das Teil mit deinem Schrank ergibt, ob du schon etwas sehr Ähnliches hast und ob es ins Budget passt.
            {aiAvailable ? " Kategorie, Farbe und Formalität ergänzt die KI (ca. 0,002 USD)." : ""}
          </p>
        ) : (
          <p className={cn("mb-4 max-w-2xl leading-relaxed text-muted", embedded ? "text-xs" : "text-sm")}>
            Link zu einem Teil einfügen, das du kaufen möchtest: Die App zählt, wie viele Outfits es mit deinem Schrank ergibt, ob du schon etwas sehr Ähnliches
            hast und ob es ins Budget passt – und sagt dir klar: Kaufen, Überlegen oder Eher nicht. {aiAvailable ? "Kategorie, Farbe und Formalität ergänzt die KI (ca. 0,002 USD)." : ""}
          </p>
        )}
        <form
          className="flex flex-col gap-3 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            void check();
          }}
        >
          <Input aria-label="Produktlink" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://shop.example/produkt …" className="font-mono text-[13px]" />
          <Button type="submit" disabled={loading || !extractUrls(link).length}>
            {loading ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : null}
            {loading ? "Wird geprüft …" : "Prüfen"}
          </Button>
        </form>
        {error && (
          <div className="mt-4 space-y-2 text-sm">
            <p className="text-danger">{error.message}</p>
            {error.bookmarklet && (
              <p className="text-xs leading-relaxed text-muted">
                Tipp: Über das Lesezeichen <Link href="/wardrobe/bookmarklet" className="underline underline-offset-4 hover:text-ink">„In My Wardrobe übernehmen“</Link> lässt sich die Seite
                als Kleidungsstück übernehmen; für die Kaufberatung funktioniert es noch nicht.
              </p>
            )}
          </div>
        )}
      </section>

      {loaded && f && cand && (
        <section className={cn("grid gap-8 rounded-(--radius-card) border border-line bg-surface lg:grid-cols-[16rem_1fr_1fr]", embedded ? "p-5" : "p-6 md:p-8")}>
          <div className="space-y-3">
            <div className="aspect-[4/5] overflow-hidden rounded-sm border border-line bg-photo">
              {image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={image} alt={f.name} className="h-full w-full object-contain p-2" />
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-muted">Kein Bild</div>
              )}
            </div>
            <div>
              {f.brand && <p className="eyebrow">{f.brand}</p>}
              <p className="text-[15px] leading-snug text-ink">{f.name || "Unbenanntes Teil"}</p>
              <p className="mt-1 text-sm text-ink-soft">
                {f.purchase_price != null ? `${f.purchase_price.toLocaleString("de-DE", { minimumFractionDigits: 2 })} ${f.currency || "EUR"}` : "Preis unbekannt"}
                {f.retailer ? ` · ${f.retailer}` : ""}
              </p>
            </div>
            {loaded.result.aiNotice && <p className="text-xs text-muted">{loaded.result.aiNotice}</p>}
            {loaded.result.duplicates.length > 0 && (
              <p className="rounded-sm bg-sand/15 px-3 py-2 text-xs text-ink-soft">
                Möglicherweise schon im Kleiderschrank: {loaded.result.duplicates.map((d) => d.name).join(", ")}
              </p>
            )}
          </div>

          <div className="space-y-5">
            <p className="eyebrow">Angaben für die Bewertung</p>
            <p className="-mt-3 text-xs text-muted">Stimmt etwas nicht? Korrigiere es – die Bewertung wird sofort neu berechnet.</p>
            <div>
              <Label htmlFor="adv-cat">Kategorie</Label>
              <Select id="adv-cat" value={cand.category_id ?? ""} onChange={(e) => assess({ ...cand, category_id: e.target.value || null, subcategory_id: null })}>
                <option value="">– unbekannt –</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
              {parent && parent.children.length > 0 && (
                <Select aria-label="Unterkategorie" className="mt-2" value={cand.subcategory_id ?? ""} onChange={(e) => assess({ ...cand, subcategory_id: e.target.value || null })}>
                  <option value="">– keine Unterkategorie –</option>
                  {parent.children.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="adv-color">Hauptfarbe</Label>
                <Select id="adv-color" value={cand.primary_color ?? ""} onChange={(e) => assess({ ...cand, primary_color: e.target.value || null })}>
                  <option value="">– unbekannt –</option>
                  {cand.primary_color && !COLOR_NAMES.includes(cand.primary_color) && <option value={cand.primary_color}>{cand.primary_color}</option>}
                  {COLOR_NAMES.map((c) => <option key={c} value={c}>{c}</option>)}
                </Select>
              </div>
              <div>
                <Label htmlFor="adv-formality">Formalität</Label>
                <Select id="adv-formality" value={cand.formality ?? ""} onChange={(e) => assess({ ...cand, formality: e.target.value ? Number(e.target.value) : null })}>
                  <option value="">– unbekannt –</option>
                  {Object.entries(FORMALITY).map(([k, v]) => <option key={k} value={k}>{k} · {v}</option>)}
                </Select>
              </div>
            </div>
            <div>
              <p className="mb-2 text-xs font-medium tracking-wide text-ink-soft">Jahreszeiten</p>
              <div className="flex flex-wrap gap-1.5">
                {SEASON_KEYS.map((s) => (
                  <Chip key={s} selected={cand.seasons.includes(s)} onClick={() => assess({ ...cand, seasons: cand.seasons.includes(s) ? cand.seasons.filter((x) => x !== s) : [...cand.seasons, s] })}>
                    {SEASONS[s]}
                  </Chip>
                ))}
              </div>
            </div>

            <div className="space-y-3 border-t border-line pt-5">
              {saved ? (
                <div className="space-y-2 text-sm">
                  <p className="flex items-center gap-2 text-ink"><Heart aria-hidden className="h-4 w-4 fill-ink" strokeWidth={1.5} /> Auf der Wunschliste gespeichert.</p>
                  <Link href="/wishlist" className="text-muted underline underline-offset-4 hover:text-ink">Zur Wunschliste</Link>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label htmlFor="adv-priority">Priorität</Label>
                      <Select id="adv-priority" value={priority} onChange={(e) => setPriority(Number(e.target.value))}>
                        {Object.entries(PRIORITIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                      </Select>
                    </div>
                    <div>
                      <Label htmlFor="adv-target">Zielpreis (optional)</Label>
                      <Input id="adv-target" inputMode="decimal" value={targetPrice} onChange={(e) => setTargetPrice(e.target.value)} placeholder="z. B. 79" />
                    </div>
                  </div>
                  <Button onClick={save} disabled={pending}>
                    <Heart aria-hidden className="h-4 w-4" strokeWidth={1.5} /> Auf die Wunschliste
                  </Button>
                  <FieldError>{saveError}</FieldError>
                </>
              )}
            </div>
          </div>

          <div>
            {assessError ? (
              <p className="text-sm text-danger">{assessError}</p>
            ) : assessment ? (
              <div className={pending ? "opacity-60 transition-opacity" : undefined}>
                <AssessmentPanel data={assessment} pieces={assessment.pieces} newImageUrl={loaded.result.staged[0]?.thumbnailUrl ?? image} money={{ price: f.purchase_price, budgetLeft }} />
              </div>
            ) : (
              <p className="flex items-center gap-2 text-sm text-muted"><Loader2 aria-hidden className="h-4 w-4 animate-spin" /> Wird berechnet …</p>
            )}
          </div>
        </section>
      )}

      {!loaded && !error && (
        <p className="flex items-start gap-2 text-xs leading-relaxed text-muted">
          <Bookmark aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
          Gespeicherte Wunschteile findest du unter „Wunschliste“ – dort lassen sie sich nach dem Kauf mit einem Klick in den Kleiderschrank übernehmen.
        </p>
      )}
    </div>
  );
}
