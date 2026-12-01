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
