import { parse, type HTMLElement } from "node-html-parser";

/**
 * Extrahiert Produktdaten aus dem HTML einer Shopseite.
 * Reihenfolge: JSON-LD (Schema.org Product/ProductGroup) → Open Graph / Produkt-Meta
 * → Microdata → allgemeine Meta-Tags. Alle Werte stammen aus NICHT vertrauenswürdigen
 * Quellen: sie werden gekürzt, bereinigt und nur als Daten weiterverwendet.
 */

export type ParsedProduct = {
  sourceUrl: string;
  canonicalUrl: string | null;
  retailer: string | null;
  name: string | null;
  brand: string | null;
  model: string | null;
  sku: string | null;
  gtin: string | null;
  color: string | null;
  material: string | null;
  size: string | null;
  category: string | null;
  description: string | null;
  price: number | null;
  currency: string | null;
  availability: string | null;
  images: string[];
  /** Welche Quellen tatsächlich Daten geliefert haben */
  sources: Array<"json-ld" | "open-graph" | "microdata" | "meta">;
};

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
type JsonObject = { [k: string]: Json };

const MAX_TEXT = 300;
const MAX_DESCRIPTION = 3000;
const MAX_IMAGES = 8;

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", auml: "ä", ouml: "ö", uuml: "ü",
  Auml: "Ä", Ouml: "Ö", Uuml: "Ü", szlig: "ß", eacute: "é", egrave: "è", reg: "®", trade: "™", ndash: "–", mdash: "—",
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e] ?? m;
  });
}

/** Entfernt HTML-Tags, Steuerzeichen und überflüssige Leerzeichen; kürzt auf max Zeichen. */
export function cleanText(value: unknown, max = MAX_TEXT): string | null {
  if (value == null) return null;
  if (typeof value !== "string" && typeof value !== "number") return null;
  const s = decodeEntities(String(value))
    .replace(/<[^>]*>/g, " ")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!s) return null;
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

function asArray<T>(v: T | T[] | undefined | null): T[] {
  if (v == null) return [];
  return Array.isArray(v) ? v : [v];
}

function isObject(v: Json | undefined): v is JsonObject {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function typeIncludes(node: JsonObject, ...types: string[]) {
  return asArray(node["@type"]).some((t) => typeof t === "string" && types.includes(t.replace(/^.*[/#]/, "")));
}

function textOf(v: Json | undefined): string | null {
  if (v == null) return null;
  if (typeof v === "string" || typeof v === "number") return cleanText(v);
  if (Array.isArray(v)) return textOf(v[0]);
  if (isObject(v)) return textOf(v.name ?? v["@value"] ?? v.value);
  return null;
}

function parsePrice(v: unknown): number | null {
  if (v == null) return null;
  if (typeof v === "number") return Number.isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : null;
  if (typeof v !== "string") return null;
  let s = v.replace(/[^\d.,]/g, "");
  if (!s) return null;
  // „1.299,95“ (de) vs. „1,299.95“ (en) vs. „129,95“
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma > lastDot) s = s.replace(/\./g, "").replace(",", ".");
  else s = s.replace(/,/g, "");
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 && n < 1_000_000 ? Math.round(n * 100) / 100 : null;
}

function cleanCurrency(v: unknown): string | null {
  const s = typeof v === "string" ? v.trim().toUpperCase() : "";
  if (/^[A-Z]{3}$/.test(s)) return s;
  if (s === "€") return "EUR";
  if (s === "$") return "USD";
  if (s === "£") return "GBP";
  return null;
}

function cleanAvailability(v: unknown): string | null {
  const s = typeof v === "string" ? v.replace(/^.*[/#]/, "") : null;
  return s ? cleanText(s, 40) : null;
}

/**
 * Zerlegt Bildangaben im srcset-Format („a.jpg, b.jpg 2x“ bzw. „a.jpg 440w, b.jpg 788w“),
 * die manche Shops in JSON-LD schreiben. Größte Variante zuerst.
 */
export function splitImageCandidates(value: string): string[] {
  const parts = value.split(/,\s+(?=(?:https?:)?\/\/|\/)/).map((x) => x.trim()).filter(Boolean);
  if (parts.length <= 1 && !/\s\d+(?:\.\d+)?[xw]$/.test(value.trim())) return [value.trim()];
  const ranked = parts.map((part, i) => {
    const m = part.match(/^(\S+)(?:\s+(\d+(?:\.\d+)?)([xw]))?$/);
    const url = m ? m[1] : part.split(/\s+/)[0];
    const n = m?.[2] ? Number(m[2]) : 1;
    // Breitenangaben (w) grob in Dichte umrechnen, damit beide Formen vergleichbar sind
    const score = m?.[3] === "w" ? n / 400 : n;
    return { url, score, i };
  });
  return ranked.sort((a, b) => b.score - a.score || a.i - b.i).map((r) => r.url);
}

function imageUrls(v: Json | undefined): string[] {
  const out: string[] = [];
  for (const item of asArray(v)) {
    if (typeof item === "string") out.push(...splitImageCandidates(item));
    else if (isObject(item)) {
      const u = item.contentUrl ?? item.url ?? item.thumbnailUrl;
      for (const x of asArray(u)) if (typeof x === "string") out.push(...splitImageCandidates(x));
    }
  }
  return out;
}

const fold = (s: string) =>
  s.toLocaleLowerCase("de").replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[^a-z0-9]/g, "");

function urlPath(u: string, base: string): string | null {
  try {
    return new URL(u.startsWith("www.") ? `https://${u}` : u, base).pathname.replace(/\/+$/, "").toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Wählt bei Produktgruppen die Variante, die zur aufgerufenen Seite gehört:
 * gleicher URL-Pfad (Artikelnummer) oder eine Farbe, die als Wert in der URL steht.
 * Ohne eindeutigen Treffer: null (dann keine variantenspezifischen Daten übernehmen).
 */
export function pickVariant(variants: JsonObject[], pageUrl: string): JsonObject | null {
  if (!variants.length) return null;
  const pagePath = urlPath(pageUrl, pageUrl);
  const byPath = variants.filter((v) => {
    const urls = [v.url, ...asArray(v.offers).filter(isObject).map((o) => o.url)].filter((x): x is string => typeof x === "string");
    return urls.some((u) => urlPath(u, pageUrl) === pagePath);
  });
  const byPathColors = new Set(byPath.map((v) => fold(textOf(v.color) ?? "")));
  if (byPath.length && byPathColors.size === 1) return byPath[0];

  let params: string[] = [];
  try {
    params = [...new URL(pageUrl).searchParams.values()].map(fold).filter(Boolean);
  } catch {
    params = [];
  }
  const pool = byPath.length ? byPath : variants;
  const byColor = pool.filter((v) => {
    const c = fold(textOf(v.color) ?? "");
    return c.length >= 3 && params.includes(c);
  });
  return byColor[0] ?? null;
}

function flattenJsonLd(value: Json, out: JsonObject[], depth = 0) {
  if (depth > 6 || value == null) return;
  if (Array.isArray(value)) {
    for (const v of value) flattenJsonLd(v, out, depth + 1);
    return;
  }
  if (!isObject(value)) return;
  out.push(value);
  if (value["@graph"]) flattenJsonLd(value["@graph"], out, depth + 1);
  if (value.mainEntity) flattenJsonLd(value.mainEntity, out, depth + 1);
  if (value.itemListElement) flattenJsonLd(value.itemListElement, out, depth + 1);
  if (value.item) flattenJsonLd(value.item, out, depth + 1);
}

function readJsonLd(root: HTMLElement): JsonObject[] {
  const nodes: JsonObject[] = [];
  for (const script of root.querySelectorAll('script[type="application/ld+json"]').slice(0, 20)) {
    const raw = script.rawText.trim();
    if (!raw || raw.length > 500_000) continue;
    try {
      flattenJsonLd(JSON.parse(raw) as Json, nodes);
    } catch {
      // Manche Shops liefern fehlerhaftes JSON – ignorieren
    }
  }
  return nodes;
}

type Layer = Omit<ParsedProduct, "sourceUrl" | "canonicalUrl" | "retailer" | "sources">;

function emptyPartial(): Layer {
  return {
    name: null, brand: null, model: null, sku: null, gtin: null, color: null, material: null, size: null,
    category: null, description: null, price: null, currency: null, availability: null, images: [],
  };
}

function fromJsonLd(nodes: JsonObject[], pageUrl: string): Layer | null {
  const product =
    nodes.find((n) => typeIncludes(n, "Product") && n.name && !n.hasVariant && nodes.every((g) => !asArray(g.hasVariant).includes(n))) ??
    nodes.find((n) => typeIncludes(n, "ProductGroup")) ??
    nodes.find((n) => typeIncludes(n, "Product", "IndividualProduct", "ProductModel"));
  if (!product) return null;

  const variants = asArray(product.hasVariant).filter(isObject);
  const colors = new Set(variants.map((v) => fold(textOf(v.color) ?? "")).filter(Boolean));
  // Variante nur übernehmen, wenn sie eindeutig zur Seite passt; bei nur einer Farbe ist jede Variante gleichwertig
  const variant = pickVariant(variants, pageUrl) ?? (colors.size <= 1 ? (variants[0] ?? null) : null);
  const ambiguous = variants.length > 0 && !variant;

  const p = emptyPartial();
  p.name = textOf(product.name) ?? textOf(variant?.name) ?? textOf(variants[0]?.name);
  p.brand = textOf(product.brand) ?? textOf(product.manufacturer) ?? textOf(variant?.brand) ?? textOf(variants[0]?.brand);
  p.model = textOf(product.model) ?? textOf(product.mpn) ?? textOf(product.productGroupID);
  p.sku = textOf(product.sku) ?? textOf(variant?.sku);
  p.gtin = textOf(product.gtin13 ?? product.gtin ?? product.gtin14 ?? product.gtin12 ?? product.gtin8) ?? null;
  p.color = textOf(product.color) ?? textOf(variant?.color);
  p.material = textOf(product.material) ?? textOf(variant?.material) ?? (colors.size <= 1 ? textOf(variants[0]?.material) : null);
  p.size = textOf(product.size) ?? null;
  p.category = textOf(product.category);
  p.description =
    typeof product.description === "string" ? cleanText(product.description, MAX_DESCRIPTION) : textOf(product.description);
  // Bilder: passende Variante zuerst. Bei mehrdeutigen Farbvarianten keine JSON-LD-Bilder
  // (das Gruppenbild zeigt oft eine andere Farbe) – dann gelten die Seitenbilder (Open Graph).
  p.images = variant ? [...imageUrls(variant.image), ...(colors.size <= 1 ? imageUrls(product.image) : [])] : ambiguous ? [] : imageUrls(product.image);

  const offers = [...asArray(product.offers), ...(variant ? asArray(variant.offers) : variants.flatMap((v) => asArray(v.offers)))].filter(isObject);
  const flatOffers = offers.flatMap((o) => (typeIncludes(o, "AggregateOffer") && o.offers ? asArray(o.offers).filter(isObject) : [o]));
  const offer = flatOffers.find((o) => o.price != null) ?? offers[0];
  if (offer) {
    p.price = parsePrice(offer.price ?? offer.lowPrice ?? (isObject(offer.priceSpecification) ? offer.priceSpecification.price : null));
    p.currency =
      cleanCurrency(offer.priceCurrency) ??
      (isObject(offer.priceSpecification) ? cleanCurrency(offer.priceSpecification.priceCurrency) : null);
    p.availability = cleanAvailability(offer.availability);
  }
  return p;
}

function meta(root: HTMLElement, ...keys: string[]): string | null {
  for (const key of keys) {
    const el =
      root.querySelector(`meta[property="${key}"]`) ??
      root.querySelector(`meta[name="${key}"]`) ??
      root.querySelector(`meta[itemprop="${key}"]`);
    const v = el?.getAttribute("content");
    if (v && v.trim()) return v;
  }
  return null;
}

function metaAll(root: HTMLElement, key: string): string[] {
  return root
    .querySelectorAll(`meta[property="${key}"], meta[name="${key}"]`)
    .map((el) => el.getAttribute("content") ?? "")
    .filter(Boolean);
}

function fromOpenGraph(root: HTMLElement): Layer | null {
  const p = emptyPartial();
  p.name = cleanText(meta(root, "og:title", "twitter:title"));
  p.description = cleanText(meta(root, "og:description", "twitter:description"), MAX_DESCRIPTION);
  p.images = [...metaAll(root, "og:image"), ...metaAll(root, "og:image:secure_url"), ...metaAll(root, "twitter:image")];
  p.brand = cleanText(meta(root, "product:brand", "og:brand"));
  p.color = cleanText(meta(root, "product:color"));
  p.material = cleanText(meta(root, "product:material"));
  p.price = parsePrice(meta(root, "product:price:amount", "og:price:amount"));
  p.currency = cleanCurrency(meta(root, "product:price:currency", "og:price:currency"));
  p.availability = cleanAvailability(meta(root, "product:availability", "og:availability"));
  p.category = cleanText(meta(root, "product:category"));
  const has = p.name || p.images.length || p.price != null;
  return has ? p : null;
}

function fromMicrodata(root: HTMLElement): Layer | null {
  const scope = root.querySelector('[itemtype*="schema.org/Product"]');
  if (!scope) return null;
  const prop = (name: string) => {
    const el = scope.querySelector(`[itemprop="${name}"]`);
    if (!el) return null;
    return el.getAttribute("content") ?? el.getAttribute("src") ?? el.getAttribute("href") ?? el.text;
  };
  const p = emptyPartial();
  p.name = cleanText(prop("name"));
  p.brand = cleanText(prop("brand"));
  p.color = cleanText(prop("color"));
  p.material = cleanText(prop("material"));
  p.sku = cleanText(prop("sku"));
  p.model = cleanText(prop("mpn") ?? prop("model"));
  p.price = parsePrice(prop("price"));
  p.currency = cleanCurrency(prop("priceCurrency"));
  p.description = cleanText(prop("description"), MAX_DESCRIPTION);
  const img = prop("image");
  p.images = img ? [img] : [];
  return p.name || p.price != null ? p : null;
}

function resolveImages(urls: string[], base: string): string[] {
  const out: string[] = [];
  for (const raw of urls) {
    const u = decodeEntities(raw.trim());
    if (!u || u.startsWith("data:")) continue;
    try {
      const abs = new URL(u.startsWith("//") ? `https:${u}` : u, base);
      if (abs.protocol !== "https:" && abs.protocol !== "http:") continue;
      const s = abs.toString();
      if (s.length <= 2048 && !out.includes(s)) out.push(s);
    } catch {
      // ungültige Bild-URL ignorieren
    }
    if (out.length >= MAX_IMAGES) break;
  }
  return out;
}

export function parseProductHtml(html: string, pageUrl: string): ParsedProduct {
  const root = parse(html.length > 3_000_000 ? html.slice(0, 3_000_000) : html, {
    blockTextElements: { script: true, style: false, noscript: false, pre: false },
  });

  const sources: ParsedProduct["sources"] = [];
  const layers: Layer[] = [];
  const ld = fromJsonLd(readJsonLd(root), pageUrl);
  if (ld) {
    layers.push(ld);
    sources.push("json-ld");
  }
  const og = fromOpenGraph(root);
  if (og) {
    layers.push(og);
    sources.push("open-graph");
  }
  const md = fromMicrodata(root);
  if (md) {
    layers.push(md);
    sources.push("microdata");
  }
  const general = emptyPartial();
  general.name = cleanText(root.querySelector("title")?.text);
  general.description = cleanText(meta(root, "description"), MAX_DESCRIPTION);
  if (general.name || general.description) {
    layers.push(general);
    sources.push("meta");
  }

  const merged = emptyPartial();
  for (const key of Object.keys(merged) as (keyof Layer)[]) {
    if (key === "images") continue;
    for (const layer of layers) {
      const v = layer[key];
      if (v != null && v !== "") {
        (merged as Record<string, unknown>)[key] = v;
        break;
      }
    }
  }

  const canonicalRaw = root.querySelector('link[rel="canonical"]')?.getAttribute("href") ?? meta(root, "og:url");
  let canonicalUrl: string | null = null;
  if (canonicalRaw) {
    try {
      const c = new URL(canonicalRaw, pageUrl);
      if (c.protocol === "https:" || c.protocol === "http:") canonicalUrl = c.toString();
    } catch {
      canonicalUrl = null;
    }
  }

  let retailer = cleanText(meta(root, "og:site_name"), 80);
  // Manche Shops setzen og:site_name fälschlich auf den Produkt- oder Seitentitel
  // (z. B. bergzeit.de) – dann lieber den Domainnamen verwenden als falsche Daten.
  const norm = (x: string | null | undefined) => (x ?? "").toLocaleLowerCase("de").replace(/\s+/g, " ").trim();
  if (retailer && (norm(retailer) === norm(merged.name) || norm(retailer) === norm(cleanText(meta(root, "og:title"), 200)))) {
    retailer = null;
  }
  if (!retailer) {
    try {
      retailer = new URL(pageUrl).hostname.replace(/^www\./, "");
    } catch {
      retailer = null;
    }
  }

  return {
    sourceUrl: pageUrl,
    canonicalUrl,
    retailer,
    ...merged,
    images: resolveImages(layers.flatMap((l) => l.images), pageUrl),
    sources,
  };
}

/** Sichtbarer Text der Seite (gekürzt) als Zusatzkontext für die KI, falls strukturierte Daten fehlen. */
export function visibleTextExcerpt(html: string, max = 4000): string {
  const root = parse(html, { blockTextElements: { script: false, style: false, noscript: false } });
  root.querySelectorAll("script, style, noscript, svg, nav, footer, header, form").forEach((n) => n.remove());
  const main = root.querySelector("main") ?? root.querySelector("article") ?? root;
  return cleanText(main.text, max) ?? "";
}
