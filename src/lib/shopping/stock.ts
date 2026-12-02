/**
 * Verfügbarkeit einer Produktseite prüfen (reine Logik, unit-getestet).
 * Quelle sind die strukturierten Daten der Seite (JSON-LD, Schema.org Product/ProductGroup/Offer),
 * die Shops für Suchmaschinen ausliefern. Fremde Daten: nur gelesen, nie ausgeführt.
 */
import type { SizeField } from "@/lib/style/schema";
import type { Slot } from "@/lib/outfits/slots";
import { detectGender, type Gender, urlWords } from "./product-page";

export type StockStatus =
  /** Lieferbar, und die gewünschte Größe ist ausdrücklich lieferbar */
  | "size_available"
  /** Lieferbar; Größe nicht geprüft (keine Größe im Profil oder Shop nennt keine Größen) */
  | "available"
  /** Lieferbar, aber die gewünschte Größe nicht */
  | "size_unavailable"
  /** Ausverkauft / nicht mehr erhältlich */
  | "sold_out"
  /** Keine Produktseite (Such-/Kategorieseite, Weiterleitung auf Kategorie/Startseite, Fehlerseite) */
  | "not_product"
  /** Seite existiert nicht (404/410) */
  | "gone"
  /** Nicht prüfbar (Shop blockiert automatische Abrufe; Produktseite ohne strukturierte Daten) – wird nicht angezeigt */
  | "unknown";

export type StockCheck = {
  status: StockStatus;
  /** Lieferbare Größen laut Seite (gekürzt), leer wenn unbekannt */
  sizesInStock: string[];
  /** Gesuchte Größe (aus dem Stilprofil) */
  wantedSize: string | null;
  /** Erstes Produktbild laut strukturierten Daten (für das Model-Bild) */
  image: string | null;
  /** Preis laut Seite (niedrigstes lieferbares Angebot), sonst null */
  price?: number | null;
  currency?: string | null;
  /** Produktname laut Seite (strukturierte Daten), sonst null */
  name?: string | null;
  /** Herren/Damen/Unisex laut Seite bzw. Adresse, sonst null */
  gender?: Gender | null;
  /** Bei Kategorie-/Suchseiten: Links zu einzelnen Produkten auf der Seite (werden einzeln geprüft) */
  listingUrls?: string[];
};

/** Diese Ergebnisse werden nie angezeigt (nicht Prüfbares auch nicht: nur bestätigte Produktseiten zählen). */
export const REJECTED: StockStatus[] = ["size_unavailable", "sold_out", "not_product", "gone", "unknown"];
/** Bestätigt lieferbar. */
export const CONFIRMED: StockStatus[] = ["size_available", "available"];

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
type Obj = { [k: string]: Json };
const isObj = (v: Json | undefined): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const arr = (v: Json | undefined): Json[] => (v == null ? [] : Array.isArray(v) ? v : [v]);
const text = (v: Json | undefined): string | null => {
  if (typeof v === "string") return v.trim() || null;
  if (typeof v === "number") return String(v);
  if (isObj(v)) return text(v.name ?? v["@value"] ?? null);
  return null;
};
const types = (o: Obj) => arr(o["@type"]).map((t) => String(t).toLowerCase());

/** Größe aus dem Stilprofil, die für ein Teil dieses Bereichs gilt. */
export function sizeFieldFor(slot: Slot | "other", type: string): SizeField | null {
  if (type === "shirts") return "shirt";
  if (type === "dresses" || type === "jumpsuits" || type === "skirts") return "dress";
  if (slot === "top" || slot === "mid_layer") return "top";
  if (slot === "outerwear" || slot === "one_piece") return "jacket";
  if (slot === "bottom") return "bottom";
  if (slot === "shoes") return "shoes";
  return null;
}

/** Ein Profilwert, z. B. „M“, „50“, „32/32“, „43“, „W32 L34“. */
export function sizeMatches(wanted: string, offered: string): boolean {
  const norm = (s: string) => s.toUpperCase().replace(/\s+/g, "");
  const w = norm(wanted);
  const o = norm(offered);
  if (!w || !o) return false;
  if (w === o) return true;
  // Buchstabengrößen: exakt (M ≠ XM, L ≠ XL)
  const letters = /^(XXS|XS|S|M|L|XL|XXL|XXXL|[2-5]XL)$/;
  if (letters.test(w)) return o.split(/[^A-Z0-9]+/).includes(w);
  // Zahlengrößen: gleiche Zahlenfolge (43 ↔ „43 EU“, 32/32 ↔ „W32 L32“), Kommas als Dezimaltrenner
  const nums = (s: string) => (s.replace(/,/g, ".").match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
  const wn = nums(w);
  const on = nums(o);
  return wn.length > 0 && wn.length === on.length && wn.every((n, i) => n === on[i]);
}

function availabilityOf(v: Json | undefined): "in" | "out" | null {
  const s = text(v ?? null)?.toLowerCase().replace(/^.*[/#]/, "");
  if (!s) return null;
  if (/(instock|limitedavailability|onlineonly|instoreonly|presale|preorder|backorder)/.test(s)) return "in";
  if (/(outofstock|soldout|discontinued)/.test(s)) return "out";
  return null;
}

type Offer = { avail: "in" | "out" | null; size: string | null; price: number | null; currency: string | null };

function priceOf(v: Json | undefined): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v.replace(",", ".")) : NaN;
  return Number.isFinite(n) && n > 0 && n < 100_000 ? Math.round(n * 100) / 100 : null;
}

function collectOffers(node: Obj, size: string | null, out: Offer[]) {
  for (const o of arr(node.offers).filter(isObj)) {
    if (types(o).includes("aggregateoffer") && o.offers) {
      collectOffers(o, size, out);
      continue;
    }
    const item = isObj(o.itemOffered ?? null) ? (o.itemOffered as Obj) : null;
    const spec = isObj(o.priceSpecification ?? null) ? (o.priceSpecification as Obj) : null;
    out.push({
      avail: availabilityOf(o.availability),
      size: text(o.size ?? null) ?? text(item?.size ?? null) ?? size,
      price: priceOf(o.price ?? o.lowPrice ?? spec?.price ?? undefined),
      currency: text(o.priceCurrency ?? spec?.priceCurrency ?? null),
    });
  }
}

function jsonLdNodes(html: string): Obj[] {
  const nodes: Obj[] = [];
  const re = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) && nodes.length < 200) {
    try {
      const walk = (v: Json) => {
        for (const x of arr(v)) {
          if (!isObj(x)) continue;
          nodes.push(x);
          if (x["@graph"]) walk(x["@graph"]);
        }
      };
      walk(JSON.parse(m[1].trim()) as Json);
    } catch {
      /* fehlerhaftes JSON-LD ignorieren */
    }
  }
  return nodes;
}

const LISTING_TYPES = ["itemlist", "collectionpage", "searchresultspage", "offercatalog"];

function metaContent(html: string, key: string): string | null {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${key.replace(/[.:]/g, "\\$&")}["'][^>]*>`, "i");
  const tag = html.match(re)?.[0];
  const m = tag?.match(/content=["']([^"']*)["']/i);
  return m ? m[1].trim() || null : null;
}

/** Hinweise, dass es eine einzelne Produktseite ist, auch ohne JSON-LD (Open Graph, Mikrodaten). */
function productSignals(html: string): boolean {
  return /^product/i.test(metaContent(html, "og:type") ?? "") || !!metaContent(html, "product:price:amount") || /itemtype=["']https?:\/\/schema\.org\/Product["']/i.test(html);
}

/** Herren/Damen: Zielgruppe in den Daten, Adresse, Produktname, Kategoriepfad, Seitentitel. */
function genderOf(html: string, nodes: Obj[], products: Obj[], url: string | null): Gender | null {
  const audience = products.flatMap((p) => [
    ...arr(p.audience).filter(isObj).flatMap((a) => [text(a.suggestedGender ?? null), text(a.audienceType ?? null)]),
    text(p.gender ?? null),
  ]);
  const crumbs = nodes
    .filter((n) => types(n).includes("breadcrumblist"))
    .flatMap((n) => arr(n.itemListElement).filter(isObj).map((e) => text(e.name ?? null) ?? (isObj(e.item ?? null) ? text((e.item as Obj).name ?? null) : null)))
    .filter(Boolean)
    .join(" ");
  const title = metaContent(html, "og:title") ?? html.match(/<title[^>]*>([^<]{1,300})<\/title>/i)?.[1] ?? null;
  return detectGender([
    ...audience,
    url ? urlWords(url) : null,
    ...products.map((p) => text(p.name ?? null)),
    crumbs || null,
    ...products.map((p) => text(p.category ?? null)),
    title,
  ]);
}

/**
 * Bewertet das HTML einer Produktseite. `pathChanged`: Die Seite wurde auf einen anderen Pfad
 * umgeleitet (typisch für ausgelistete Artikel → Kategorie- oder Startseite). `url`: endgültige Adresse.
 */
export function checkStock(html: string, opts: { wantedSize: string | null; pathChanged: boolean; url?: string | null }): StockCheck {
  const nodes = jsonLdNodes(html);
  const products = nodes.filter((n) => types(n).some((t) => t === "product" || t === "productgroup"));
  let price: { price: number | null; currency: string | null } = { price: null, currency: null };
  const name = products.map((p) => text(p.name ?? null)).find(Boolean)?.slice(0, 160) ?? null;
  const gender = genderOf(html, nodes, products, opts.url ?? null);
  const result = (status: StockStatus, sizesInStock: string[] = [], image: string | null = null): StockCheck => ({
    status, sizesInStock: sizesInStock.slice(0, 30), wantedSize: opts.wantedSize, image, ...price, name, gender,
  });
  if (!products.length) {
    // Liste (Suche, Kategorie) oder gar keine Produkthinweise → keine Produktseite; sonst Produktseite ohne Daten
    const listing = nodes.some((n) => types(n).some((t) => LISTING_TYPES.includes(t)));
    return result(opts.pathChanged || listing || !productSignals(html) ? "not_product" : "unknown");
  }
  // Mehrere verschiedene Produkte ohne gemeinsame Gruppe: Listen- oder Vergleichsseite
  const distinct = new Set(products.filter((p) => !types(p).includes("productgroup")).map((p) => text(p.name ?? null) ?? ""));
  if (distinct.size > 3 && !products.some((p) => types(p).includes("productgroup"))) return result("not_product");

  const offers: Offer[] = [];
  for (const p of products) {
    collectOffers(p, text(p.size ?? null), offers);
    for (const v of arr(p.hasVariant).filter(isObj)) collectOffers(v, text(v.size ?? null), offers);
  }
  const img = products.map((p) => arr(p.image)[0]).find((i) => i != null);
  const image = typeof img === "string" ? img : isObj(img ?? null) ? text((img as Obj).url ?? (img as Obj).contentUrl ?? null) : null;

  // Preis: günstigstes lieferbares Angebot (bzw. irgendeins, wenn nichts als lieferbar markiert ist)
  // – in der gewünschten Größe, falls die Seite Preise je Größe nennt
  const pricedAll = offers.filter((o) => o.price != null && o.avail !== "out").sort((a, b) => a.price! - b.price!);
  const inSize = opts.wantedSize ? pricedAll.filter((o) => o.size && sizeMatches(opts.wantedSize!, o.size)) : [];
  const priced = inSize.length ? inSize : pricedAll;
  if (priced[0]) price = { price: priced[0].price, currency: priced[0].currency && /^[A-Z]{3}$/.test(priced[0].currency) ? priced[0].currency : "EUR" };

  const known = offers.filter((o) => o.avail);
  if (!known.length) return result("unknown", [], image);
  const inStock = known.filter((o) => o.avail === "in");
  if (!inStock.length) return result("sold_out", [], image);

  const sizes = [...new Set(inStock.map((o) => o.size).filter((s): s is string => Boolean(s)))];
  if (!opts.wantedSize || !known.some((o) => o.size)) return result("available", sizes, image);
  return result(sizes.some((s) => sizeMatches(opts.wantedSize!, s)) ? "size_available" : "size_unavailable", sizes, image);
}

/** Pfad hat sich durch Weiterleitung wesentlich geändert (ohne Groß-/Kleinschreibung, Schrägstrich am Ende, Query). */
export function pathChanged(requested: string, final: string): boolean {
  try {
    const a = new URL(requested);
    const b = new URL(final);
    const p = (u: URL) => u.pathname.replace(/\/+$/, "").toLowerCase();
    return a.hostname.replace(/^www\./, "") !== b.hostname.replace(/^www\./, "") || p(a) !== p(b);
  } catch {
    return true;
  }
}

/** Produkt-JSON eines Shopify-Shops (`/products/<handle>.js`): Lieferbarkeit je Variante. */
export function shopifyStock(data: unknown, wantedSize: string | null): Pick<StockCheck, "status" | "sizesInStock"> | null {
  if (!data || typeof data !== "object") return null;
  const d = data as { variants?: unknown; options?: unknown };
  if (!Array.isArray(d.variants) || !d.variants.length) return null;
  const optionNames = Array.isArray(d.options) ? d.options.map((o) => (typeof o === "string" ? o : typeof o === "object" && o && "name" in o ? String((o as { name: unknown }).name) : "")) : [];
  const sizeIdx = optionNames.findIndex((n) => /gr(ö|oe)(ß|ss)e|size|taille|weite|länge/i.test(n));
  type V = { available?: unknown; option1?: unknown; option2?: unknown; option3?: unknown; title?: unknown };
  const variants = d.variants as V[];
  const sizeOf = (v: V) => {
    const opts = [v.option1, v.option2, v.option3].map((x) => (typeof x === "string" ? x : null));
    return sizeIdx >= 0 ? opts[sizeIdx] : (opts.find(Boolean) ?? (typeof v.title === "string" ? v.title : null));
  };
  const inStock = variants.filter((v) => v.available === true);
  if (!inStock.length) return { status: "sold_out", sizesInStock: [] };
  const sizes = [...new Set(inStock.map(sizeOf).filter((x): x is string => Boolean(x) && x !== "Default Title"))];
  if (!wantedSize || !sizes.length) return { status: "available", sizesInStock: sizes };
  return { status: sizes.some((x) => sizeMatches(wantedSize, x)) ? "size_available" : "size_unavailable", sizesInStock: sizes };
}

/** Shopify-Produktpfad → URL des Produkt-JSON, sonst null. */
export function shopifyJsonUrl(url: string): string | null {
  try {
    const u = new URL(url);
    const m = u.pathname.match(/^(\/[a-z]{2}(?:-[a-z]{2})?)?\/(?:collections\/[^/]+\/)?products\/([^/?#.]+)\/?$/i);
    return m ? `${u.origin}${m[1] ?? ""}/products/${m[2]}.js` : null;
  } catch {
    return null;
  }
}
