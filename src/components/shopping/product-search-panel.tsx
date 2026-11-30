"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { ExternalLink, Search } from "lucide-react";
import { searchProductsAction } from "@/app/(app)/shopping/actions";
import type { ProductSearchResult } from "@/lib/ai/product-search";
import { Button, buttonClasses } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";

const parsePrice = (v: string) => {
  const n = Number(v.replace(/\./g, "").replace(",", "."));
  return v.trim() && Number.isFinite(n) && n >= 1 ? Math.round(n) : null;
};

/**
 * Websuche nach konkreten Produkten zu einer Empfehlung oder einem allgemeinen Wunsch.
 * Kostenpflichtig (Hinweis vor dem Start). Treffer sind ungeprüft – „Prüfen“ führt in die Kaufberatung.
 */
export function ProductSearchPanel({
  categoryId,
  subcategoryId,
  color,
  formality,
  aiAvailable,
}: {
  categoryId: string | null;
  subcategoryId: string | null;
  color: string | null;
  formality: number | null;
  aiAvailable: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [details, setDetails] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [result, setResult] = useState<ProductSearchResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (!aiAvailable) return null;

  function search() {
    setError(null);
    start(async () => {
      const r = await searchProductsAction({ categoryId, subcategoryId, color, formality, details: details.trim() || null, maxPrice: parsePrice(maxPrice) });
      if (r.ok) setResult(r.data);
      else setError(r.error);
    });
  }

  if (!open) {
    return (
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
        <Search aria-hidden className="h-3.5 w-3.5" strokeWidth={1.5} /> Produkte suchen
      </Button>
    );
  }

  return (
    <div className="w-full space-y-3 rounded-sm border border-line bg-canvas p-3">
      <form
        className="grid gap-2 sm:grid-cols-[1fr_7rem_auto] sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          search();
        }}
      >
        <div>
          <Label htmlFor={`ps-d-${categoryId}-${color}`} className="text-xs">Genauer (optional)</Label>
          <Input id={`ps-d-${categoryId}-${color}`} value={details} onChange={(e) => setDetails(e.target.value)} maxLength={120} placeholder="z. B. Chino, Slim Fit, Baumwolle" className="h-9 text-sm" />
        </div>
        <div>
          <Label htmlFor={`ps-p-${categoryId}-${color}`} className="text-xs">Max. Preis €</Label>
          <Input id={`ps-p-${categoryId}-${color}`} inputMode="numeric" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} placeholder="optional" className="h-9 text-sm" />
        </div>
        <Button size="sm" type="submit" disabled={pending}>{pending ? "Sucht …" : "Suchen"}</Button>
      </form>
      <p className="text-[11px] leading-relaxed text-muted">
        Websuche über Claude: meist 0,02–0,04 USD je Suchvorgang (bis zu 4 Suchen + Auswertung), zählt zum KI-Kostenlimit. Treffer sind ungeprüft – Preise laut Suchergebnis.
      </p>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {result && (
        <div className="space-y-2">
          {result.products.length === 0 ? (
            <p className="text-sm text-muted">{result.note ?? "Keine passenden Produktseiten gefunden."}</p>
          ) : (
            <ul className="divide-y divide-line rounded-sm border border-line bg-surface">
              {result.products.map((p) => (
                <li key={p.url} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-ink" title={p.name}>
                      {p.brand ? `${p.brand} · ` : ""}
                      {p.name}
                    </p>
                    <p className="text-xs text-muted">
                      {p.host}
                      {p.price != null && ` · ${p.price.toLocaleString("de-DE", { style: "currency", currency: p.currency ?? "EUR" })} laut Suche`}
                    </p>
                    {p.reason && <p className="mt-0.5 line-clamp-2 text-xs text-ink-soft">{p.reason}</p>}
                  </div>
                  <div className="flex items-center gap-1">
                    <Link href={`/shopping?check=${encodeURIComponent(p.url)}`} className={buttonClasses("secondary", "sm")}>Prüfen</Link>
                    <a href={p.url} target="_blank" rel="noopener noreferrer nofollow" aria-label={`${p.name} im Shop öffnen`} className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:text-ink">
                      <ExternalLink aria-hidden className="h-4 w-4" strokeWidth={1.5} />
                    </a>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <p className="text-[11px] text-muted">
            {result.searches} Suche{result.searches === 1 ? "" : "n"}
            {result.queries.length ? ` („${result.queries.join("“, „")}“)` : ""}
            {result.discarded > 0 && ` · ${result.discarded} Treffer ohne belegten Link verworfen`}
          </p>
        </div>
      )}
    </div>
  );
}
