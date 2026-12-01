/** Prüfung der von der KI gemeldeten Suchtreffer (reine Logik, unit-getestet). */

export type ReportedProduct = {
  name: string;
  brand: string | null;
  url: string;
  retailer: string;
  price: number | null;
  currency: string | null;
  reason: string;
};

export type FoundProduct = ReportedProduct & { host: string };

const clean = (s: string, max: number) => s.replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

function canonical(u: URL): string {
  const path = u.pathname.replace(/\/+$/, "") || "/";
  return `${u.hostname.replace(/^www\./, "").toLowerCase()}${path}`;
}

/**
 * Liefert die passende URL aus den Suchergebnissen oder null.
 * Gleich gilt: gleicher Host (ohne www) und gleicher Pfad (ohne abschließenden Schrägstrich).
 * Übernommen wird die URL aus dem Suchergebnis, nicht die vom Modell geschriebene.
 */
export function matchSearchUrl(url: string, seen: readonly string[]): string | null {
  let target: URL;
  try {
    target = new URL(url);
  } catch {
    return null;
  }
  if (target.protocol !== "https:" && target.protocol !== "http:") return null;
  const key = canonical(target);
  for (const s of seen) {
    try {
      const u = new URL(s);
      if ((u.protocol === "https:" || u.protocol === "http:") && canonical(u) === key) return u.toString();
    } catch {
      /* ungültiges Suchergebnis ignorieren */
    }
  }
  return null;
}

/** Bereinigt die Meldung: nur belegte Links, keine Dubletten, Texte gekürzt, Preise plausibel. */
export function sanitizeProducts(list: ReportedProduct[], resolve: (url: string) => string | null, max = 8): { products: FoundProduct[]; discarded: number } {
  const products: FoundProduct[] = [];
  let discarded = 0;
  for (const p of list) {
    const url = resolve(p.url);
    if (!url) {
      discarded++;
      continue;
    }
    if (products.some((x) => x.url === url)) continue;
    const price = p.price != null && Number.isFinite(p.price) && p.price > 0 && p.price < 100_000 ? Math.round(p.price * 100) / 100 : null;
    const currency = p.currency && /^[A-Za-z]{3}$/.test(p.currency.trim()) ? p.currency.trim().toUpperCase() : p.currency?.trim() === "€" ? "EUR" : null;
    products.push({
      name: clean(p.name, 160) || "Produkt",
      brand: p.brand ? clean(p.brand, 80) || null : null,
      url,
      retailer: clean(p.retailer, 80),
      price,
      currency: price != null ? (currency ?? "EUR") : null,
      reason: clean(p.reason, 240),
      host: new URL(url).hostname.replace(/^www\./, ""),
    });
  }
  return { products: products.slice(0, max), discarded };
}
