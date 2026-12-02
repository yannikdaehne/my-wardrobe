/** Suchanfrage für den Produktkatalog bauen (reine Logik, unit-getestet). */
import { pieceKeywords } from "@/lib/shopping/product-page";

/**
 * Pflichtbegriffe je Art (TYPE_INFO-Schlüssel): Mindestens einer muss im Namen, in der Marke/Farbe oder in der
 * Kategorie des Artikels stehen. Bewusst eng – ein Loafer-Wunsch soll keine Sneaker liefern.
 */
export const TYPE_TERMS: Record<string, string[]> = {
  t_shirts: ["t-shirt", "tshirt", "tee"],
  polos: ["polo", "poloshirt"],
  shirts: ["hemd", "bluse", "oberhemd", "businesshemd", "leinenhemd", "flanellhemd"],
  sweaters: ["pullover", "pulli", "sweater", "strickpullover"],
  knitwear: ["strickpullover", "pullover", "strick", "sweater", "knit"],
  cardigans: ["cardigan", "strickjacke"],
  sweatshirts: ["sweatshirt", "sweater"],
  hoodies: ["hoodie", "kapuzenpullover", "kapuzensweatshirt"],
  turtlenecks: ["rollkragenpullover", "rollkragen", "turtleneck"],
  vests: ["weste", "gilet", "pullunder"],
  jeans: ["jeans"],
  chinos: ["chino", "chinohose", "chinos"],
  trousers: ["stoffhose", "hose", "bundfaltenhose", "trousers"],
  suit_trousers: ["anzughose"],
  shorts: ["shorts", "bermuda"],
  casual_pants: ["hose", "cargohose", "jogger"],
  sport_pants: ["sporthose", "jogginghose", "trainingshose"],
  leather_jackets: ["lederjacke"],
  bomber_jackets: ["bomberjacke", "blouson", "bomber"],
  transition_jackets: ["übergangsjacke", "jacke", "blouson", "fieldjacket"],
  winter_jackets: ["winterjacke", "daunenjacke", "parka", "steppjacke"],
  wool_coats: ["wollmantel", "mantel", "coat"],
  trench_coats: ["trenchcoat", "trench"],
  sport_coats: ["sakko"],
  blazers: ["blazer"],
  sneakers: ["sneaker"],
  chelsea_boots: ["chelsea"],
  boots: ["stiefel", "boots", "boot", "stiefelette", "schnürstiefel"],
  loafers: ["loafer", "mokassin", "pennyloafer"],
  derbies: ["derby", "schnürschuh"],
  oxfords: ["oxford"],
  sport_shoes: ["laufschuh", "sportschuh", "trainingsschuh", "running"],
  sandals: ["sandale", "sandalen"],
  belts: ["gürtel", "ledergürtel", "belt"],
  scarves: ["schal", "scarf"],
  beanies: ["mütze", "beanie", "strickmütze"],
  ties: ["krawatte", "fliege"],
  bags: ["tasche", "rucksack", "bag"],
  suits: ["anzug", "suit", "hosenanzug"],
  blouses: ["bluse", "blouse", "tunika", "hemdbluse"],
  tops: ["=top", "tanktop", "trägertop", "camisole"],
  skirts: ["=rock", "röcke", "skirt", "minirock", "midirock", "maxirock", "bleistiftrock", "faltenrock"],
  leggings: ["leggings", "leggins"],
  pumps: ["pumps", "slingpumps", "high-heels"],
  ballerinas: ["ballerina", "ballerinas", "ballerinaschuh"],
  ankle_boots: ["stiefelette", "stiefeletten", "ankle-boots", "ankleboots"],
  mules: ["mules", "mule", "pantolette"],
  heeled_sandals: ["sandalette", "sandaletten"],
  // „kleid“ exakt (sonst träfe „kleid:*“ auch „Kleidung“), dazu typische Zusammensetzungen
  dresses: ["=kleid", "=kleider", "dress", "sommerkleid", "midikleid", "maxikleid", "minikleid", "etuikleid", "blusenkleid", "strickkleid", "hemdblusenkleid", "wickelkleid"],
  jumpsuits: ["jumpsuit", "overall", "einteiler", "playsuit"],
  // Allgemeine Bereiche aus „Passendes Teil finden“
  "slot:one_piece": ["anzug", "=kleid", "=kleider", "jumpsuit", "hosenanzug"],
  "slot:accessory": ["gürtel", "schal", "mütze", "krawatte", "einstecktuch", "handschuhe", "tasche", "beanie"],
};

const STOP = new Set([
  "herren", "damen", "farbe", "schnitt", "gerade", "geschnitten", "klassisch", "klassische", "klassischer", "aus", "mit",
  "und", "oder", "für", "der", "die", "das", "ein", "eine", "einem", "einen", "dunkel", "hell", "gern", "gerne", "bitte",
  "etwas", "sehr", "nicht", "ohne", "passend", "passt", "soll", "sollte", "möchte", "suche", "zum", "zur", "den", "dem",
]);

const TERM = /^[a-zäöüß0-9][a-zäöüß0-9-]{1,29}$/;

function words(text: string | null | undefined): string[] {
  return (text ?? "")
    .toLowerCase()
    .split(/[^a-zäöüß0-9-]+/)
    .map((w) => w.replace(/^-+|-+$/g, ""))
    .filter((w) => TERM.test(w));
}

/** tsquery-Ausdruck: Wörter mit Präfixsuche („chino:*“ findet auch „Chinohose“); Bindestrich-Wörter und „=wort“ exakt. */
const term = (w: string) => (w.startsWith("=") ? w.slice(1) : w.includes("-") ? w : `${w}:*`);

export type CatalogQuery = { must: string; should: string | null; mustTerms: string[]; shouldWords: string[] };

/**
 * Anfrage aus Art und Beschreibung: Pflichtbegriffe aus der Art (oder, bei „other“, aus dem Namen erkannt),
 * dazu Farbe, Material und weitere Wörter für die Reihenfolge. null = keine sinnvolle Suche möglich.
 */
export function catalogQuery(
  typeKey: string | null,
  texts: { label?: string | null; color?: string | null; details?: string | null; wish?: string | null; hint?: string | null },
): CatalogQuery | null {
  let mustTerms = typeKey ? (TYPE_TERMS[typeKey] ?? []) : [];
  if (!mustTerms.length) mustTerms = pieceKeywords(texts.label).bases.filter((b) => TERM.test(b));
  if (!mustTerms.length) return null;
  const should = [...new Set([...words(texts.color), ...words(texts.label), ...words(texts.wish), ...words(texts.details), ...words(texts.hint)])]
    .filter((w) => w.length >= 3 && !STOP.has(w) && !mustTerms.includes(w) && !mustTerms.includes(`=${w}`))
    .slice(0, 14);
  return {
    must: [...new Set(mustTerms)].map(term).join(" | "),
    should: should.length ? should.map(term).join(" | ") : null,
    mustTerms,
    shouldWords: should,
  };
}

/**
 * Trifft ein Artikel die Beschreibung (Farbe, Material, Schnitt …)? Mindestens ein Wort muss vorkommen –
 * auch zusammengesetzt („navy“ in „Navyblau“, „dunkelbraun“ enthält „braun“). Ohne Beschreibung: ja.
 */
export function matchesWords(text: string, shouldWords: string[]): boolean {
  if (!shouldWords.length) return true;
  const t = text.toLowerCase();
  const tokens = t.split(/[^a-zäöüß0-9]+/).filter((x) => x.length >= 4);
  return shouldWords.some((w) => (w.length >= 3 && t.includes(w)) || tokens.some((x) => w.includes(x)));
}

/** Höchstens n Artikel je Marke, damit nicht eine Marke alle Plätze belegt; gleiche Namen nur einmal. */
export function diversify<T extends { brand: string | null; name: string }>(rows: T[], perBrand = 2): T[] {
  const brands = new Map<string, number>();
  const names = new Set<string>();
  return rows.filter((r) => {
    const name = r.name.toLowerCase().replace(/\s+/g, " ").trim();
    const brand = (r.brand ?? "").toLowerCase();
    if (names.has(name) || (brands.get(brand) ?? 0) >= perBrand) return false;
    names.add(name);
    brands.set(brand, (brands.get(brand) ?? 0) + 1);
    return true;
  });
}
