/**
 * Händler-Feeds einlesen (reine Logik, unit-getestet): CSV (Komma, Tab, Pipe, Semikolon) und JSON Lines,
 * Spaltennamen von Awin (Standard und Google-Format) sowie gängige Namen anderer Netzwerke.
 * Feed-Inhalte sind Daten: Nur geprüfte, gekürzte Felder werden übernommen; Links nur über https.
 */
import { type Gender, genderOfText } from "@/lib/shopping/product-page";

/** Eine Zeile des Feeds nach dem Einlesen (eine Größenvariante). */
export type FeedRow = {
  externalId: string;
  groupId: string | null;
  merchant: string | null;
  brand: string | null;
  name: string;
  description: string | null;
  url: string;
  productUrl: string | null;
  imageUrl: string | null;
  price: number;
  oldPrice: number | null;
  currency: string;
  category: string | null;
  color: string | null;
  sizes: string[];
  gender: Gender | null;
  inStock: boolean;
  adult: boolean;
};

/** Ein Artikel im Katalog (Größenvarianten zusammengefasst). */
export type CatalogProduct = Omit<FeedRow, "groupId" | "adult"> & { merchant: string };

// --- CSV ---------------------------------------------------------------------

/** Trennzeichen aus der Kopfzeile erraten (außerhalb von Anführungszeichen gezählt). */
export function detectDelimiter(headerLine: string): string {
  const counts: Record<string, number> = { ",": 0, "\t": 0, "|": 0, ";": 0 };
  let quoted = false;
  for (const ch of headerLine) {
    if (ch === '"') quoted = !quoted;
    else if (!quoted && ch in counts) counts[ch]++;
  }
  const [best, n] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  return n > 0 ? best : ",";
}

/**
 * Streaming-CSV-Parser (RFC 4180: Felder in Anführungszeichen dürfen Trennzeichen, "" und Zeilenumbrüche enthalten).
 * push() liefert alle vollständigen Datensätze, end() den Rest.
 */
export class CsvParser {
  private field = "";
  private record: string[] = [];
  private quoted = false;
  private afterQuote = false;
  private delimiter: string | null;
  private headerBuf = "";

  constructor(delimiter?: string) {
    this.delimiter = delimiter ?? null;
  }

  push(text: string): string[][] {
    if (!this.delimiter) {
      this.headerBuf += text;
      const nl = this.headerBuf.indexOf("\n");
      if (nl < 0 && this.headerBuf.length < 100_000) return [];
      this.delimiter = detectDelimiter(nl < 0 ? this.headerBuf : this.headerBuf.slice(0, nl));
      text = this.headerBuf;
      this.headerBuf = "";
    }
    const out: string[][] = [];
    const d = this.delimiter;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (this.quoted) {
        if (ch === '"') {
          if (text[i + 1] === '"') {
            this.field += '"';
            i++;
          } else if (i + 1 === text.length) {
            // Ende des Blocks: ob "" folgt, entscheidet der nächste Block
            this.quoted = false;
            this.afterQuote = true;
          } else {
            this.quoted = false;
          }
        } else this.field += ch;
        continue;
      }
      if (this.afterQuote) {
        this.afterQuote = false;
        if (ch === '"') {
          this.field += '"';
          this.quoted = true;
          continue;
        }
      }
      if (ch === '"' && this.field === "") this.quoted = true;
      else if (ch === d) {
        this.record.push(this.field);
        this.field = "";
      } else if (ch === "\n") {
        this.record.push(this.field.replace(/\r$/, ""));
        this.field = "";
        if (this.record.length > 1 || this.record[0] !== "") out.push(this.record);
        this.record = [];
      } else this.field += ch;
    }
    return out;
  }

  end(): string[][] {
    const rest = this.headerBuf ? this.push("\n") : [];
    if (this.field !== "" || this.record.length) {
      this.record.push(this.field.replace(/\r$/, ""));
      this.field = "";
      const r = this.record;
      this.record = [];
      if (r.length > 1 || r[0] !== "") rest.push(r);
    }
    return rest;
  }
}

/** Datensätze mit der Kopfzeile zu Objekten (Spaltennamen klein, ohne „Fashion:“-Präfix). */
export function headerKeys(header: string[]): string[] {
  return header.map((h) => h.replace(/^﻿/, "").trim().toLowerCase().replace(/^(fashion|g|google):/, ""));
}

export function toRecord(keys: string[], values: string[]): Record<string, string> {
  const r: Record<string, string> = {};
  keys.forEach((k, i) => {
    if (k && values[i] != null && values[i] !== "" && !(k in r)) r[k] = values[i];
  });
  return r;
}

/** Eine JSON-Lines-Zeile (Google-Format) in ein flaches Objekt; verschachtelte Preise {value, currency} werden Text. */
export function jsonLineRecord(line: string): Record<string, string> | null {
  let v: unknown;
  try {
    v = JSON.parse(line);
  } catch {
    return null;
  }
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const r: Record<string, string> = {};
  for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
    const key = k.trim().toLowerCase().replace(/^(fashion|g|google):/, "");
    if (val == null) continue;
    if (typeof val === "string" || typeof val === "number" || typeof val === "boolean") r[key] = String(val);
    else if (Array.isArray(val)) r[key] = val.filter((x) => typeof x === "string" || typeof x === "number").join(",");
    else if (typeof val === "object") {
      const o = val as Record<string, unknown>;
      if (o.value != null) r[key] = `${o.value}${typeof o.currency === "string" ? ` ${o.currency}` : ""}`;
    }
  }
  return r;
}

// --- Felder ------------------------------------------------------------------

const ALIASES = {
  id: ["aw_product_id", "product_id", "id", "offer_id", "sku", "merchant_product_id", "productid", "sku_id"],
  group: ["item_group_id", "parent_product_id", "product_group_id", "group_id", "parent_sku"],
  name: ["product_name", "title", "name", "productname"],
  brand: ["brand_name", "brand", "manufacturer"],
  merchant: ["merchant_name", "advertiser_name", "program_name", "programname", "retailer", "shop"],
  trackingUrl: ["aw_deep_link", "tracking_url", "trackingurl", "tracking_link", "affiliate_link", "deeplink", "producturl"],
  productUrl: ["merchant_deep_link", "deep_link", "link", "product_url", "url", "landing_page_url"],
  image: ["merchant_image_url", "large_image", "aw_image_url", "image_link", "image_url", "imageurl", "image", "merchant_thumb_url"],
  price: ["search_price", "sale_price", "price", "store_price", "display_price", "current_price"],
  oldPrice: ["rrp_price", "product_price_old", "base_price", "original_price", "old_price", "regular_price"],
  currency: ["currency", "price_currency"],
  category: ["merchant_category", "merchant_product_category_path", "category_name", "product_type", "category", "google_product_category", "categories"],
  color: ["colour", "color", "farbe"],
  size: ["size", "sizes", "available_sizes", "groesse", "größe"],
  gender: ["suitable_for", "gender", "geschlecht"],
  age: ["age_group", "agegroup"],
  stock: ["in_stock", "availability", "stock_status", "is_for_sale", "instock"],
  quantity: ["stock_quantity", "quantity"],
  description: ["description", "product_short_description", "short_description"],
} as const;

const pick = (r: Record<string, string>, keys: readonly string[]) => {
  for (const k of keys) {
    const v = r[k]?.trim();
    if (v) return v;
  }
  return null;
};

const clean = (s: string | null, max: number) => (s ? s.replace(/<[^>]*>/g, " ").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max) || null : null);

/** Nur https-Links ohne Zugangsdaten; „//cdn…“ wird ergänzt. */
export function safeHttpsUrl(raw: string | null, max = 2000): string | null {
  if (!raw) return null;
  const s = raw.trim().startsWith("//") ? `https:${raw.trim()}` : raw.trim();
  if (s.length > max) return null;
  try {
    const u = new URL(s);
    if (u.protocol !== "https:" || u.username || u.password || !u.hostname.includes(".")) return null;
    return u.toString();
  } catch {
    return null;
  }
}

/** „59,95“, „59.95 EUR“, „1.299,00 €“ → Zahl; Währung aus dem Text, falls vorhanden. */
export function parsePrice(raw: string | null): { value: number; currency: string | null } | null {
  if (!raw) return null;
  const currency = raw.match(/(?:^|[^A-Za-z])([A-Z]{3})(?![A-Za-z])/)?.[1] ?? (raw.includes("€") ? "EUR" : null);
  let num = raw.replace(/[^\d.,]/g, "");
  if (!num) return null;
  if (num.includes(",") && num.includes(".")) num = num.lastIndexOf(",") > num.lastIndexOf(".") ? num.replace(/\./g, "").replace(",", ".") : num.replace(/,/g, "");
  else if (num.includes(",")) num = /,\d{3}$/.test(num) && !/^0,/.test(num) ? num.replace(/,/g, "") : num.replace(",", ".");
  const value = Math.round(Number(num) * 100) / 100;
  return Number.isFinite(value) && value > 0 && value < 100_000 ? { value, currency } : null;
}

export function parseGender(raw: string | null): Gender | null {
  if (!raw) return null;
  const s = raw.trim().toLowerCase();
  if (/unisex|beide|both/.test(s)) return "unisex";
  if (/^(m|male|men|mens|men's|herren|herr|mann|männer|männlich|man)$/.test(s)) return "men";
  if (/^(f|w|female|women|womens|women's|damen|dame|frau|frauen|weiblich|woman)$/.test(s)) return "women";
  return genderOfText(s);
}

/** Lieferbar? Unbekannt zählt als lieferbar nur, wenn der Feed keine Angabe macht. */
export function parseInStock(stock: string | null, quantity: string | null): boolean {
  if (quantity != null && /^\d+$/.test(quantity.trim())) return Number(quantity) > 0;
  if (!stock) return true;
  const s = stock.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (/^(0|false|no|nein|n)$/.test(s) || /out_of_stock|outofstock|sold_out|ausverkauft|nicht_lieferbar|discontinued|preorder|backorder/.test(s)) return false;
  return true;
}

/** Größenangaben normalisieren: „S, M | L“ → [S, M, L]; „Größe 42“ → [42]. */
export function parseSizes(raw: string | null): string[] {
  if (!raw) return [];
  return [
    ...new Set(
      raw
        .split(/[,;|]/)
        .map((s) => s.replace(/^\s*(größe|groesse|gr\.|size)\s*/i, "").trim().toUpperCase().slice(0, 20))
        .filter(Boolean),
    ),
  ].slice(0, 80);
}

const KIDS = /\b(kinder|kids?|baby|babys|jungen|mädchen|girls?|boys?|junior|teen|kleinkind|infant|toddler|newborn)\b/i;
const NOT_FASHION =
  /\b(parfum|parfüm|eau de|kosmetik|make-?up|beauty|pflege|duft|möbel|wohnen|home|küche|deko|spielzeug|elektronik|bettwäsche|handtuch|kerze|gutschein|geschenkkarte|gift card|lebensmittel|wein)\b/i;
const FASHION =
  /(bekleidung|kleidung|mode|fashion|apparel|clothing|schuh|shoe|sneaker|stiefel|boot|hose|jeans|chino|jacke|mantel|parka|blazer|sakko|anzug|hemd|bluse|shirt|polo|pullover|strick|cardigan|sweat|hoodie|kleid|rock|bluse|leggings|pumps|ballerina|jumpsuit|gürtel|schal|mütze|cap|tasche|krawatte|socken|loafer|mokassin|accessoire|uhr)/i;

/** Mode für Erwachsene? Kinderartikel, Kosmetik, Wohnen u. Ä. fallen weg. */
export function isAdultFashion(row: Pick<FeedRow, "name" | "category" | "adult">): boolean {
  const text = `${row.category ?? ""} ${row.name}`;
  if (!row.adult || KIDS.test(text) || NOT_FASHION.test(row.category ?? "")) return false;
  return FASHION.test(text);
}

/** Einen Feed-Datensatz prüfen und übernehmen; null, wenn Pflichtangaben fehlen oder ungültig sind. */
export function mapRecord(r: Record<string, string>, defaults: { merchant: string; currency?: string }): FeedRow | null {
  const externalId = clean(pick(r, ALIASES.id), 120);
  const name = clean(pick(r, ALIASES.name), 300);
  const productUrl = safeHttpsUrl(pick(r, ALIASES.productUrl));
  const url = safeHttpsUrl(pick(r, ALIASES.trackingUrl)) ?? productUrl;
  // Aktueller Preis: niedrigster Angebotspreis; Streichpreis nur, wenn höher
  const prices = ALIASES.price.map((k) => parsePrice(r[k] ?? null)).filter((p): p is NonNullable<typeof p> => p != null);
  const current = prices.length ? prices.reduce((a, b) => (b.value < a.value ? b : a)) : null;
  if (!externalId || !name || !url || !current) return null;
  const old = [parsePrice(pick(r, ALIASES.oldPrice)), ...prices].filter((p) => p && p.value > current.value).map((p) => p!.value);
  const currency = (clean(pick(r, ALIASES.currency), 3)?.toUpperCase() ?? current.currency ?? defaults.currency ?? "EUR").replace(/[^A-Z]/g, "");
  if (currency.length !== 3) return null;
  const category = clean(pick(r, ALIASES.category), 300);
  const age = pick(r, ALIASES.age)?.toLowerCase() ?? null;
  return {
    externalId,
    groupId: clean(pick(r, ALIASES.group), 120),
    merchant: clean(pick(r, ALIASES.merchant), 120) ?? defaults.merchant,
    brand: clean(pick(r, ALIASES.brand), 120),
    name,
    description: clean(pick(r, ALIASES.description), 1000),
    url,
    productUrl,
    imageUrl: safeHttpsUrl(pick(r, ALIASES.image)),
    price: current.value,
    oldPrice: old.length ? Math.max(...old) : null,
    currency,
    category,
    color: clean(pick(r, ALIASES.color), 80),
    sizes: parseSizes(pick(r, ALIASES.size)),
    gender: parseGender(pick(r, ALIASES.gender)) ?? genderOfText(`${category ?? ""} ${name}`),
    inStock: parseInStock(pick(r, ALIASES.stock), pick(r, ALIASES.quantity)),
    adult: !age || /adult|erwachsen/.test(age),
  };
}

const groupKey = (row: FeedRow) => {
  if (row.groupId) return `g:${row.groupId}`;
  // Größenvarianten ohne Gruppen-ID: gleiche Produktseite (ohne Parameter) bzw. gleicher Name + Farbe
  if (row.productUrl) {
    const u = new URL(row.productUrl);
    return `u:${u.hostname}${u.pathname}`;
  }
  return `n:${row.name.toLowerCase()}|${row.color?.toLowerCase() ?? ""}`;
};

/**
 * Sammelt Feed-Zeilen: nur Mode für Erwachsene, Größenvarianten werden zu einem Artikel
 * (lieferbare Größen vereint, niedrigster lieferbarer Preis).
 */
export class CatalogCollector {
  readonly products = new Map<string, CatalogProduct>();
  skipped = 0;
  rows = 0;

  constructor(private readonly max = 150_000) {}

  add(row: FeedRow | null): void {
    this.rows++;
    if (!row || !isAdultFashion(row)) {
      this.skipped++;
      return;
    }
    const key = groupKey(row);
    const prev = this.products.get(key);
    if (!prev) {
      if (this.products.size >= this.max) {
        this.skipped++;
        return;
      }
      const { groupId, adult, ...rest } = row;
      void adult;
      this.products.set(key, { ...rest, externalId: groupId ?? row.externalId, sizes: row.inStock ? row.sizes : [], merchant: row.merchant ?? "" });
      return;
    }
    if (row.inStock) {
      const sizes = [...new Set([...prev.sizes, ...row.sizes])].slice(0, 80);
      const cheaper = !prev.inStock || row.price < prev.price;
      this.products.set(key, {
        ...prev,
        inStock: true,
        sizes,
        price: cheaper ? row.price : prev.price,
        oldPrice: cheaper ? row.oldPrice : prev.oldPrice,
        url: prev.inStock ? prev.url : row.url,
        imageUrl: prev.imageUrl ?? row.imageUrl,
      });
    }
  }
}
