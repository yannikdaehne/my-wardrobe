/**
 * Ist eine gefundene Seite wirklich eine einzelne Produktseite – und für Herren oder Damen?
 * Reine Logik (unit-getestet). Quellen: Adresse, strukturierte Daten (JSON-LD), Seitentitel.
 */

export type Gender = "men" | "women" | "unisex";

/** Adressen von Such-, Kategorie- und Listenseiten (ohne Abruf erkennbar). */
export function looksLikeListingUrl(url: string): boolean {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return true;
  }
  const path = decodeURIComponent(u.pathname).toLowerCase().replace(/\/+$/, "");
  const q = u.searchParams;
  // Suchanfragen
  if (["q", "query", "search", "searchterm", "s", "k", "keyword", "keywords", "suchbegriff", "text"].some((k) => (q.get(k) ?? "").trim().length > 1) && !/\/(p|dp|product|products|artikel|item)\//.test(path)) return true;
  if (/(^|\/)(search|suche|suchergebnis|searchresults?|s|find|catalogsearch)(\/|$)/.test(path)) return true;
  // Shopify: /collections/<x>/products/<y> ist eine Produktseite
  if (/\/products\/[^/]+$/.test(path)) return false;
  // Kategorien, Marken- und Listenseiten (eindeutig)
  if (/(^|\/)(c|cat|category|categories|kategorie|kategorien|catalog|katalog|collections?|brands?|marken?|shop-by|lookbook|magazin|magazine|blog|ratgeber)(\/|$)/.test(path)) return true;
  // Schwache Hinweise (Sale, Neuheiten …): nur, wenn der letzte Abschnitt nicht wie ein Produkt aussieht
  const last = path.split("/").pop() ?? "";
  const productLike = /\.html?$/.test(last) || /\d{4,}/.test(last) || /(^|\/)(p|dp|product|produkt|artikel|item)\//.test(path);
  if (!productLike && /(^|\/)(sale|outlet|angebote|neuheiten|new-in|bestseller)(\/|$)/.test(path)) return true;
  // Startseite oder reine Bereichsseite („/herren“, „/damen/schuhe“)
  if (path === "" || /^\/(de|de-de|en|en-de)?$/.test(path)) return true;
  if (/^(\/[a-z]{2}(-[a-z]{2})?)?\/(herren|damen|men|women|mens|womens|man|woman|kinder|kids)(\/[a-z-]+){0,2}$/.test(path) && !/\d/.test(path)) return true;
  return false;
}

const WOMEN = ["damen", "frauen", "frau", "women", "womens", "woman", "ladies", "lady", "female", "femme", "donna", "mujer", "madchen", "mädchen", "girls"];
const MEN = ["herren", "herr", "männer", "maenner", "manner", "men", "mens", "man", "male", "homme", "uomo", "hombre", "jungen", "boys"];

/** Geschlecht aus einem Text; null bei keinem oder widersprüchlichem Hinweis. */
export function genderOfText(text: string | null | undefined): Gender | null {
  if (!text) return null;
  const words = text
    .toLowerCase()
    .replace(/['’]s\b/g, "s")
    .split(/[^a-zäöüß]+/)
    .filter(Boolean);
  if (words.includes("unisex")) return "unisex";
  const w = words.some((x) => WOMEN.includes(x) || /^damen|^frauen|^women/.test(x));
  const m = words.some((x) => MEN.includes(x) || /^herren|^männer/.test(x));
  if (w && m) return null;
  return w ? "women" : m ? "men" : null;
}

/**
 * Geschlecht eines Produkts: die erste eindeutige Quelle in absteigender Verlässlichkeit
 * (ausdrückliche Zielgruppe, Adresse, Produktname, Kategoriepfad, Seitentitel).
 */
export function detectGender(sources: (string | null | undefined)[]): Gender | null {
  for (const s of sources) {
    const g = genderOfText(s);
    if (g) return g;
  }
  return null;
}

/** Passt ein Produkt zur Abteilung aus dem Stilprofil? Unbekannt oder Unisex passt; „Beides“ passt immer. */
export function departmentMatches(product: Gender | null | undefined, department: "men" | "women" | "all" | null): boolean {
  if (!product || product === "unisex" || !department || department === "all") return true;
  return product === department;
}

/** Abteilung aus der Beschreibung, wie sie an die Suche geht („Herrenmode“, „Damenmode“, „Damen- oder Herrenmode“). */
export function departmentKey(label: string): "men" | "women" | "all" {
  const l = label.toLowerCase();
  if (l.includes("damen") && l.includes("herren")) return "all";
  return l.includes("damen") ? "women" : l.includes("herren") ? "men" : "all";
}

/** Pfad der Adresse als Text für die Geschlechtserkennung („/herren/schuhe/…“ → „herren schuhe …“). */
export function urlWords(url: string): string | null {
  try {
    return decodeURIComponent(new URL(url).pathname).replace(/[/_.-]+/g, " ");
  } catch {
    return null;
  }
}

/** Warum Treffer wegfielen, in Worten (nur, was zutrifft). */
export function rejectedReasons(r: { unverifiable?: number; wrongDepartment?: number }): string {
  return [
    r.unverifiable ? `${r.unverifiable} aus Shops, die keine Prüfung zulassen` : null,
    r.wrongDepartment ? `${r.wrongDepartment} aus der falschen Abteilung (Damen/Herren)` : null,
    `${r.unverifiable || r.wrongDepartment ? "sonst " : ""}Such- oder Kategorieseiten, doppelt, ausverkauft, nicht in deiner Größe oder über Budget`,
  ]
    .filter(Boolean)
    .join(", ");
}

/** Adresse sieht nach einer einzelnen Produktseite aus (für Links aus Kategorieseiten). */
export function looksLikeProductUrl(url: string): boolean {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (looksLikeListingUrl(url)) return false;
  const path = u.pathname.toLowerCase();
  const last = path.replace(/\/+$/, "").split("/").pop() ?? "";
  return /\.html?$/.test(last) || /(^|\/)(p|dp|product|produkt|products|artikel|item)\/[^/]+/.test(path) || /\d{5,}/.test(last);
}

/**
 * Produktlinks aus einer Kategorie- oder Suchseite: zuerst aus strukturierten Daten (ItemList, Product-URLs),
 * sonst aus Links derselben Seite, die wie Produktseiten aussehen. Reihenfolge der Seite bleibt erhalten.
 */
export function listingProductUrls(html: string, pageUrl: string, max = 12): string[] {
  let base: URL;
  try {
    base = new URL(pageUrl);
  } catch {
    return [];
  }
  const host = base.hostname.replace(/^www\./, "");
  const out: string[] = [];
  const add = (raw: unknown) => {
    if (typeof raw !== "string" || out.length >= max) return;
    try {
      const u = new URL(raw.replace(/&amp;/g, "&"), base);
      u.hash = "";
      if (u.protocol !== "https:" || u.hostname.replace(/^www\./, "") !== host) return;
      const s = u.toString();
      if (!out.includes(s) && looksLikeProductUrl(s)) out.push(s);
    } catch {
      /* ungültigen Link ignorieren */
    }
  };
  // 1. Strukturierte Daten
  const re = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    try {
      const walk = (v: unknown, depth = 0): void => {
        if (!v || depth > 6 || out.length >= max) return;
        if (Array.isArray(v)) return v.forEach((x) => walk(x, depth + 1));
        if (typeof v !== "object") return;
        const o = v as Record<string, unknown>;
        const t = String(o["@type"] ?? "").toLowerCase();
        if (t === "listitem") add((o.url as string) ?? (o.item as Record<string, unknown> | undefined)?.url ?? (o.item as Record<string, unknown> | undefined)?.["@id"]);
        if (t === "product") add(o.url ?? o["@id"]);
        for (const k of ["@graph", "itemListElement", "item", "mainEntity"]) if (o[k]) walk(o[k], depth + 1);
      };
      walk(JSON.parse(m[1].trim()));
    } catch {
      /* fehlerhaftes JSON-LD ignorieren */
    }
  }
  // 2. Links im HTML
  if (out.length < max) {
    const hrefs = html.matchAll(/href=["']([^"'#]{2,400})["']/gi);
    for (const h of hrefs) {
      add(h[1]);
      if (out.length >= max) break;
    }
  }
  return out;
}

const STOP = new Set(["herren", "damen", "farbe", "schnitt", "gerade", "geschnitten", "klassisch", "klassische", "klassischer", "aus", "mit", "und", "oder", "für", "der", "die", "das", "dunkel", "hell"]);

/** Grundbegriffe mit gleichbedeutenden Wörtern (Produktnamen sind oft englisch oder anders zusammengesetzt). */
const BASES: string[][] = [
  ["jacke", "jacket", "parka", "blouson"],
  ["mantel", "coat"],
  ["hose", "chino", "jeans", "pants", "trousers"],
  ["pullover", "strick", "sweater", "pulli", "knit"],
  ["cardigan", "strickjacke"],
  ["hemd", "shirt", "bluse"],
  ["polo"],
  ["sakko", "blazer"],
  ["stiefel", "boots", "boot", "stiefelette"],
  ["schuh", "loafer", "derby", "oxford", "mokassin", "sneaker"],
  ["gürtel", "belt"],
  ["schal", "scarf"],
  ["mütze", "beanie"],
  ["anzug", "suit"],
  ["weste", "vest", "gilet"],
  ["kleid", "dress", "jumpsuit"],
  ["rock", "skirt"],
  ["pumps", "ballerina", "mules", "sandalette", "stiefelette"],
];

/** Suchbegriffe eines gesuchten Teils: Wörter ab 4 Buchstaben und die erkannten Grundbegriffe (mit Synonymen). */
export function pieceKeywords(...texts: (string | null | undefined)[]): { words: string[]; bases: string[] } {
  const words = texts
    .filter(Boolean)
    .join(" ")
    .toLowerCase()
    .split(/[^a-zäöüß]+/)
    .filter((w) => w.length >= 4 && !STOP.has(w));
  const groups = BASES.filter((g) => words.some((w) => g.some((b) => w.includes(b))));
  return { words: [...new Set(words)], bases: [...new Set(groups.flat())] };
}

/** Wie genau passt ein Produktname? Anzahl gemeinsamer Wörter (Grundbegriffe zählen nicht). */
export function nameScore(name: string | null | undefined, k: { words: string[]; bases: string[] }): number {
  const n = (name ?? "").toLowerCase();
  return k.words.filter((w) => !k.bases.includes(w) && n.includes(w)).length;
}

/**
 * Passt ein Produktname aus einer Kategorieseite zum gesuchten Teil? Ist ein Grundbegriff erkennbar (Jacke, Hose …),
 * muss der Name ihn (oder ein Synonym) enthalten; sonst genügt ein gemeinsames Wort.
 */
export function nameMatchesPiece(name: string | null | undefined, k: { words: string[]; bases: string[] }): boolean {
  if (!name) return false;
  const n = name.toLowerCase();
  if (k.bases.length) return k.bases.some((b) => n.includes(b));
  return k.words.some((w) => n.includes(w));
}
