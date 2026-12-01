import { z } from "zod";
import type { Slot } from "@/lib/outfits/slots";
import type { Department, DressCode } from "@/lib/style/personal";
import { countCombinations, type WardrobePiece } from "./compatibility";
import { isSeasonRelevant, type SeasonFocus, type SeasonKey } from "./season";

/**
 * Grundgarderobe („Was dir fehlt“): Soll-Liste typischer Teile aus festen, nachvollziehbaren Regeln
 * (Mode-Abteilung, Kleiderordnung, Stilrichtungen, Hobbys, unbeliebte Farben) und Abgleich mit dem
 * Schrank. Rein rechnerisch – die KI kann die Liste optional anpassen (siehe ai/capsule.ts),
 * gezählt wird immer hier.
 */

export type CapsuleReason = "Basis" | "Arbeitsalltag" | "Stil" | "Hobby" | "Anlass" | "KI";

export type CapsuleItem = {
  key: string;
  /** Konkrete Bezeichnung, z. B. „Helles Hemd“ */
  label: string;
  slot: Slot;
  /** Kategorie-/Unterkategorie-Slugs, die zählen (leer = jeder Teil dieses Bereichs) */
  types: string[];
  /** Wortteile im Namen, die zusätzlich erfüllt sein müssen (z. B. „wander“) */
  names?: string[];
  /** Akzeptierte Farben (null = jede) */
  colors: string[] | null;
  /** Farben für den Kaufvorschlag, wenn jede Farbe zählt */
  suggest?: string[];
  formality: [number, number];
  /** Leer = ganzjährig */
  seasons: SeasonKey[];
  quantity: number;
  reason: CapsuleReason;
  /** Kurzer Anlass in Worten, z. B. „Wandern“ oder „Business Casual“ */
  because: string;
  /** Vorschlag für die Suche: Farbe, Kategorie und Unterkategorie (Slugs) */
  idea: { color: string | null; category: string; subcategory: string | null };
};

export type CapsuleProfile = {
  department: Department | null;
  dressCode: DressCode | null;
  dressCodeLabel?: string | null;
  /** Stilrichtungen mit Gewicht ≥ 0,5 */
  styles: string[];
  hobbies: string[];
  dislikedColors: string[];
  preferredColors: string[];
};

const NEUTRAL_TOPS = ["Weiß", "Creme", "Grau", "Hellgrau", "Navy", "Schwarz", "Anthrazit"];
const LIGHT_SHIRTS = ["Weiß", "Hellblau", "Blau", "Creme"];
const KNIT = ["Navy", "Grau", "Anthrazit", "Beige", "Creme", "Camel", "Oliv", "Grün", "Braun", "Bordeaux"];
const CHINO = ["Beige", "Sand", "Khaki", "Navy", "Oliv", "Grau", "Camel"];
const DENIM = ["Navy", "Blau", "Schwarz", "Anthrazit", "Grau"];
const DARK_TROUSERS = ["Grau", "Anthrazit", "Navy", "Schwarz", "Braun"];
const LEATHER = ["Braun", "Dunkelbraun", "Schwarz", "Camel"];
const COATS = ["Navy", "Camel", "Grau", "Anthrazit", "Schwarz", "Beige", "Oliv", "Braun"];

type Def = Omit<CapsuleItem, "idea"> & { idea: Omit<CapsuleItem["idea"], "color"> };

const item = (d: Def): Def => d;

function menBase(): Def[] {
  return [
    item({ key: "tshirts", label: "Schlichte T-Shirts", slot: "top", types: ["t_shirts"], colors: NEUTRAL_TOPS, formality: [1, 2], seasons: [], quantity: 3, reason: "Basis", because: "Grundausstattung", idea: { category: "tops", subcategory: "t_shirts" } }),
    item({ key: "shirts", label: "Helles Hemd", slot: "top", types: ["shirts"], colors: LIGHT_SHIRTS, formality: [2, 4], seasons: [], quantity: 2, reason: "Basis", because: "Grundausstattung", idea: { category: "tops", subcategory: "shirts" } }),
    item({ key: "polo", label: "Poloshirt", slot: "top", types: ["polos"], colors: NEUTRAL_TOPS, formality: [2, 3], seasons: ["spring", "summer"], quantity: 1, reason: "Basis", because: "Sommer", idea: { category: "tops", subcategory: "polos" } }),
    item({ key: "knit", label: "Strickpullover", slot: "mid_layer", types: ["knitwear", "sweaters", "turtlenecks", "cardigans"], colors: null, suggest: KNIT, formality: [2, 4], seasons: ["autumn", "winter", "spring"], quantity: 2, reason: "Basis", because: "Herbst und Winter", idea: { category: "tops", subcategory: "knitwear" } }),
    item({ key: "jeans", label: "Dunkle Jeans", slot: "bottom", types: ["jeans"], colors: DENIM, formality: [1, 3], seasons: [], quantity: 1, reason: "Basis", because: "Grundausstattung", idea: { category: "bottoms", subcategory: "jeans" } }),
    item({ key: "chinos", label: "Chino", slot: "bottom", types: ["chinos"], colors: null, suggest: CHINO, formality: [2, 3], seasons: [], quantity: 2, reason: "Basis", because: "Grundausstattung", idea: { category: "bottoms", subcategory: "chinos" } }),
    item({ key: "shorts", label: "Shorts", slot: "bottom", types: ["shorts"], colors: CHINO, formality: [1, 2], seasons: ["summer"], quantity: 1, reason: "Basis", because: "Sommer", idea: { category: "bottoms", subcategory: "shorts" } }),
    item({ key: "sneakers", label: "Helle Sneaker", slot: "shoes", types: ["sneakers"], colors: ["Weiß", "Creme", "Hellgrau", "Beige"], formality: [1, 3], seasons: [], quantity: 1, reason: "Basis", because: "Grundausstattung", idea: { category: "shoes", subcategory: "sneakers" } }),
    item({ key: "leather_shoes", label: "Lederschuhe", slot: "shoes", types: ["loafers", "derbies", "oxfords", "chelsea_boots"], colors: LEATHER, formality: [3, 5], seasons: [], quantity: 1, reason: "Basis", because: "Grundausstattung", idea: { category: "shoes", subcategory: "derbies" } }),
    item({ key: "belt", label: "Ledergürtel", slot: "belt", types: ["belts"], colors: LEATHER, formality: [2, 5], seasons: [], quantity: 1, reason: "Basis", because: "Grundausstattung", idea: { category: "accessories", subcategory: "belts" } }),
    item({ key: "transition_jacket", label: "Übergangsjacke", slot: "outerwear", types: ["transition_jackets", "bomber_jackets", "leather_jackets", "trench_coats"], colors: null, suggest: COATS, formality: [1, 4], seasons: ["spring", "autumn"], quantity: 1, reason: "Basis", because: "Frühling und Herbst", idea: { category: "outerwear", subcategory: "transition_jackets" } }),
    item({ key: "winter_coat", label: "Wintermantel oder -jacke", slot: "outerwear", types: ["winter_jackets", "wool_coats"], colors: null, suggest: COATS, formality: [1, 5], seasons: ["winter"], quantity: 1, reason: "Basis", because: "Winter", idea: { category: "outerwear", subcategory: "wool_coats" } }),
  ];
}

function womenBase(): Def[] {
  return [
    item({ key: "tshirts", label: "Schlichte T-Shirts und Tops", slot: "top", types: ["t_shirts"], colors: NEUTRAL_TOPS, formality: [1, 2], seasons: [], quantity: 3, reason: "Basis", because: "Grundausstattung", idea: { category: "tops", subcategory: "t_shirts" } }),
    item({ key: "blouses", label: "Bluse oder Hemdbluse", slot: "top", types: ["shirts"], colors: LIGHT_SHIRTS, formality: [2, 4], seasons: [], quantity: 2, reason: "Basis", because: "Grundausstattung", idea: { category: "tops", subcategory: "shirts" } }),
    item({ key: "knit", label: "Feinstrick-Pullover oder Cardigan", slot: "mid_layer", types: ["knitwear", "sweaters", "turtlenecks", "cardigans"], colors: null, suggest: KNIT, formality: [2, 4], seasons: ["autumn", "winter", "spring"], quantity: 2, reason: "Basis", because: "Herbst und Winter", idea: { category: "tops", subcategory: "knitwear" } }),
    item({ key: "jeans", label: "Gut sitzende Jeans", slot: "bottom", types: ["jeans"], colors: DENIM, formality: [1, 3], seasons: [], quantity: 1, reason: "Basis", because: "Grundausstattung", idea: { category: "bottoms", subcategory: "jeans" } }),
    item({ key: "trousers", label: "Stoffhose", slot: "bottom", types: ["trousers", "suit_trousers", "chinos"], colors: DARK_TROUSERS.concat(["Beige", "Creme"]), formality: [2, 4], seasons: [], quantity: 1, reason: "Basis", because: "Grundausstattung", idea: { category: "bottoms", subcategory: "trousers" } }),
    item({ key: "skirt", label: "Rock", slot: "bottom", types: [], names: ["rock"], colors: null, formality: [2, 4], seasons: [], quantity: 1, reason: "Basis", because: "Grundausstattung", idea: { category: "bottoms", subcategory: null } }),
    item({ key: "dress", label: "Vielseitiges Kleid", slot: "one_piece", types: [], names: ["kleid"], colors: null, formality: [2, 4], seasons: [], quantity: 1, reason: "Basis", because: "Grundausstattung", idea: { category: "suits", subcategory: null } }),
    item({ key: "sneakers", label: "Helle Sneaker", slot: "shoes", types: ["sneakers"], colors: ["Weiß", "Creme", "Hellgrau", "Beige"], formality: [1, 3], seasons: [], quantity: 1, reason: "Basis", because: "Grundausstattung", idea: { category: "shoes", subcategory: "sneakers" } }),
    item({ key: "boots", label: "Stiefeletten", slot: "shoes", types: ["chelsea_boots", "boots"], colors: LEATHER, formality: [2, 4], seasons: ["autumn", "winter", "spring"], quantity: 1, reason: "Basis", because: "Herbst und Winter", idea: { category: "shoes", subcategory: "chelsea_boots" } }),
    item({ key: "flats", label: "Loafer, Ballerinas oder Pumps", slot: "shoes", types: ["loafers"], colors: LEATHER.concat(["Beige", "Creme"]), formality: [2, 5], seasons: [], quantity: 1, reason: "Basis", because: "Grundausstattung", idea: { category: "shoes", subcategory: "loafers" } }),
    item({ key: "blazer", label: "Blazer", slot: "outerwear", types: ["blazers", "sport_coats"], colors: COATS, formality: [3, 5], seasons: [], quantity: 1, reason: "Basis", because: "Grundausstattung", idea: { category: "outerwear", subcategory: "blazers" } }),
    item({ key: "transition_jacket", label: "Trenchcoat oder Übergangsjacke", slot: "outerwear", types: ["trench_coats", "transition_jackets", "leather_jackets"], colors: null, suggest: COATS, formality: [2, 4], seasons: ["spring", "autumn"], quantity: 1, reason: "Basis", because: "Frühling und Herbst", idea: { category: "outerwear", subcategory: "trench_coats" } }),
    item({ key: "winter_coat", label: "Wintermantel", slot: "outerwear", types: ["wool_coats", "winter_jackets"], colors: null, suggest: COATS, formality: [1, 5], seasons: ["winter"], quantity: 1, reason: "Basis", because: "Winter", idea: { category: "outerwear", subcategory: "wool_coats" } }),
  ];
}

const bump = (list: Def[], key: string, quantity: number, extra?: Partial<Def>) => {
  const d = list.find((x) => x.key === key);
  if (d) Object.assign(d, { quantity: Math.max(d.quantity, quantity) }, extra ?? {});
};
const addOnce = (list: Def[], d: Def) => {
  if (!list.some((x) => x.key === d.key)) list.push(d);
};
const hasHobby = (hobbies: string[], ...words: string[]) => hobbies.some((h) => words.some((w) => h.toLowerCase().includes(w)));

/** Soll-Liste nach Profil (Reihenfolge: Basis, Arbeitsalltag, Stil, Hobbys). */
export function buildCapsule(p: CapsuleProfile): CapsuleItem[] {
  const women = p.department === "women";
  const list = women ? womenBase() : menBase();
  const work = p.dressCodeLabel ?? "Arbeitsalltag";

  // Arbeitsalltag
  if (p.dressCode === "smart_casual" || p.dressCode === "business_casual") {
    bump(list, women ? "blouses" : "shirts", 3, { reason: "Arbeitsalltag", because: work });
    if (!women) {
      addOnce(list, item({ key: "blazer", label: "Sakko", slot: "outerwear", types: ["sport_coats", "blazers"], colors: ["Navy", "Grau", "Anthrazit", "Braun", "Oliv", "Camel"], formality: [3, 5], seasons: [], quantity: 1, reason: "Arbeitsalltag", because: work, idea: { category: "outerwear", subcategory: "sport_coats" } }));
      addOnce(list, item({ key: "trousers", label: "Stoffhose", slot: "bottom", types: ["trousers", "suit_trousers"], colors: DARK_TROUSERS, formality: [3, 4], seasons: [], quantity: 1, reason: "Arbeitsalltag", because: work, idea: { category: "bottoms", subcategory: "trousers" } }));
    } else bump(list, "blazer", 1, { reason: "Arbeitsalltag", because: work });
  }
  if (p.dressCode === "business") {
    bump(list, women ? "blouses" : "shirts", 4, { reason: "Arbeitsalltag", because: work, formality: [3, 5] });
    addOnce(list, item({ key: "suit", label: women ? "Hosenanzug oder Kostüm" : "Anzug", slot: "one_piece", types: ["suits"], colors: ["Navy", "Grau", "Anthrazit", "Schwarz"], formality: [4, 5], seasons: [], quantity: 2, reason: "Arbeitsalltag", because: work, idea: { category: "suits", subcategory: null } }));
    if (!women) {
      addOnce(list, item({ key: "formal_shoes", label: "Elegante Lederschuhe", slot: "shoes", types: ["oxfords", "derbies"], colors: ["Schwarz", "Dunkelbraun", "Braun"], formality: [4, 5], seasons: [], quantity: 2, reason: "Arbeitsalltag", because: work, idea: { category: "shoes", subcategory: "oxfords" } }));
      addOnce(list, item({ key: "ties", label: "Krawatten", slot: "accessory", types: ["ties"], colors: null, formality: [4, 5], seasons: [], quantity: 2, reason: "Arbeitsalltag", because: work, idea: { category: "accessories", subcategory: "ties" } }));
    }
  }

  // Stilrichtungen
  const s = new Set(p.styles);
  if (s.has("old_money") || s.has("classic_menswear") || s.has("elegant")) {
    const sneaker = list.find((x) => x.key === "sneakers");
    if (sneaker && !women) Object.assign(sneaker, { key: "loafers", label: "Wildleder- oder Leder-Loafer", types: ["loafers"], colors: LEATHER.concat(["Beige"]), formality: [2, 4], reason: "Stil", because: "Klassischer Stil", idea: { category: "shoes", subcategory: "loafers" } });
    bump(list, "knit", 3, { reason: "Stil", because: "Klassischer Stil" });
  }
  if (s.has("streetwear") || s.has("sporty")) {
    addOnce(list, item({ key: "hoodie", label: "Hoodie oder Sweatshirt", slot: "mid_layer", types: ["hoodies", "sweatshirts"], colors: NEUTRAL_TOPS, formality: [1, 2], seasons: [], quantity: 1, reason: "Stil", because: s.has("streetwear") ? "Streetwear" : "Sportlicher Stil", idea: { category: "tops", subcategory: "hoodies" } }));
    bump(list, "sneakers", 2, { reason: "Stil", because: s.has("streetwear") ? "Streetwear" : "Sportlicher Stil" });
  }

  // Hobbys
  const h = p.hobbies;
  if (hasHobby(h, "wander", "trekking", "berg")) {
    addOnce(list, item({ key: "hiking_shoes", label: "Wanderschuhe", slot: "shoes", types: ["sport_shoes", "boots"], names: ["wander", "trekking", "hiking", "outdoor"], colors: null, formality: [1, 1], seasons: [], quantity: 1, reason: "Hobby", because: "Wandern", idea: { category: "shoes", subcategory: "sport_shoes" } }));
    addOnce(list, item({ key: "rain_jacket", label: "Wasserdichte Outdoor-Jacke", slot: "outerwear", types: [], names: ["regen", "wasserdicht", "outdoor", "hardshell", "funktion", "wander"], colors: null, formality: [1, 2], seasons: ["spring", "summer", "autumn"], quantity: 1, reason: "Hobby", because: "Wandern", idea: { category: "outerwear", subcategory: "transition_jackets" } }));
  }
  if (hasHobby(h, "lauf", "joggen", "fitness", "gym", "tennis", "sport")) {
    addOnce(list, item({ key: "sport_shoes", label: "Sportschuhe", slot: "shoes", types: ["sport_shoes"], colors: null, formality: [1, 1], seasons: [], quantity: 1, reason: "Hobby", because: h.find((x) => /lauf|jogg|fitness|gym|tennis|sport/i.test(x)) ?? "Sport", idea: { category: "shoes", subcategory: "sport_shoes" } }));
    addOnce(list, item({ key: "sport_pants", label: "Sporthose", slot: "bottom", types: ["sport_pants", "sportswear"], colors: null, formality: [1, 1], seasons: [], quantity: 1, reason: "Hobby", because: h.find((x) => /lauf|jogg|fitness|gym|tennis|sport/i.test(x)) ?? "Sport", idea: { category: "bottoms", subcategory: "sport_pants" } }));
  }
  if (hasHobby(h, "golf")) {
    bump(list, "polo", 2, { reason: "Hobby", because: "Golf" });
    addOnce(list, item({ key: "golf_shoes", label: "Golfschuhe", slot: "shoes", types: [], names: ["golf"], colors: null, formality: [1, 3], seasons: [], quantity: 1, reason: "Hobby", because: "Golf", idea: { category: "shoes", subcategory: "sport_shoes" } }));
  }
  if (hasHobby(h, "ski", "snowboard")) {
    addOnce(list, item({ key: "ski_jacket", label: "Skijacke", slot: "outerwear", types: [], names: ["ski", "snowboard"], colors: null, formality: [1, 1], seasons: ["winter"], quantity: 1, reason: "Hobby", because: "Skifahren", idea: { category: "outerwear", subcategory: "winter_jackets" } }));
  }
  if (hasHobby(h, "segel", "boot")) {
    addOnce(list, item({ key: "sailing_jacket", label: "Wetterfeste Jacke", slot: "outerwear", types: [], names: ["segel", "regen", "wasserdicht", "outdoor"], colors: null, formality: [1, 2], seasons: ["spring", "summer", "autumn"], quantity: 1, reason: "Hobby", because: "Segeln", idea: { category: "outerwear", subcategory: "transition_jackets" } }));
  }
  if (hasHobby(h, "theater", "konzert", "oper", "essen gehen", "feiern")) {
    if (!women) addOnce(list, item({ key: "blazer", label: "Sakko", slot: "outerwear", types: ["sport_coats", "blazers"], colors: ["Navy", "Grau", "Anthrazit", "Braun", "Oliv", "Camel"], formality: [3, 5], seasons: [], quantity: 1, reason: "Anlass", because: h.find((x) => /theater|konzert|oper|essen|feiern/i.test(x)) ?? "Ausgehen", idea: { category: "outerwear", subcategory: "sport_coats" } }));
    else bump(list, "dress", 1, { reason: "Anlass", because: "Ausgehen" });
  }

  // Unbeliebte Farben raus, Lieblingsfarben für die Idee bevorzugen
  const dis = new Set(p.dislikedColors.map((c) => c.toLowerCase()));
  const liked = p.preferredColors.map((c) => c.toLowerCase());
  return list.map((d) => {
    const colors = d.colors ? d.colors.filter((c) => !dis.has(c.toLowerCase())) : null;
    const pool = (colors ?? d.suggest ?? []).filter((c) => !dis.has(c.toLowerCase()));
    const ideaColor = pool.find((c) => liked.includes(c.toLowerCase())) ?? pool[0] ?? null;
    return { ...d, colors: colors && colors.length ? colors : null, idea: { ...d.idea, color: ideaColor } };
  });
}

// ---------------------------------------------------------------------------
// Abgleich mit dem Schrank
// ---------------------------------------------------------------------------

export type CapsulePiece = WardrobePiece & { name: string; typeSlug: string | null };

export type CapsuleEntry = {
  item: CapsuleItem;
  /** Teile, die diesen Punkt erfüllen (jedes Teil zählt nur einmal) */
  have: string[];
  missing: number;
  /** In der aktuellen bzw. kommenden Saison gebraucht */
  relevant: boolean;
  /** Neue vollständige Outfits, die ein solches Teil ermöglicht */
  outfits: number;
  /** Sortierwert (höher = wichtiger) */
  priority: number;
};

export type CapsuleStatus = {
  entries: CapsuleEntry[];
  /** Fehlende, jetzt relevante Punkte nach Wichtigkeit */
  missingNow: CapsuleEntry[];
  /** Fehlende Punkte späterer Jahreszeiten */
  missingLater: CapsuleEntry[];
  present: CapsuleEntry[];
  totalUnits: number;
  haveUnits: number;
};

const lower = (s: string | null) => (s ? s.trim().toLowerCase() : "");

/** Wortteile im Namen, an denen die Art erkannt wird, wenn keine Unterkategorie gesetzt ist. */
const TYPE_WORDS: Record<string, string[]> = {
  t_shirts: ["t-shirt", "tshirt"], polos: ["polo"], shirts: ["hemd", "bluse"],
  turtlenecks: ["rollkragen"], cardigans: ["cardigan", "strickjacke"], hoodies: ["hoodie"], sweatshirts: ["sweatshirt"], knitwear: ["strick", "pullover", "pulli"],
  jeans: ["jeans"], chinos: ["chino"], suit_trousers: ["anzughose"], trousers: ["stoffhose", "flanellhose", "bundfalten"], shorts: ["shorts"], sport_pants: ["sporthose", "jogginghose"],
  winter_jackets: ["winterjacke", "daunen", "parka"], wool_coats: ["mantel"], trench_coats: ["trench"], bomber_jackets: ["bomber"], leather_jackets: ["lederjacke"],
  sport_coats: ["sakko"], blazers: ["blazer"], transition_jackets: ["übergangsjacke", "fieldjacket", "harrington"],
  sneakers: ["sneaker", "turnschuh"], chelsea_boots: ["chelsea"], loafers: ["loafer", "mokassin"], derbies: ["derby"], oxfords: ["oxford-schuh", "oxfordschuh"],
  sport_shoes: ["laufschuh", "sportschuh", "wanderschuh"], boots: ["stiefel", "boots"], sandals: ["sandale"],
  belts: ["gürtel"], ties: ["krawatte"], scarves: ["schal"], beanies: ["mütze", "beanie"], bags: ["tasche"], suits: ["anzug"],
};

/** Art eines Teils: Unterkategorie, sonst aus dem Namen erkannt (nur innerhalb des eigenen Bereichs). */
export function typeOf(p: Pick<CapsulePiece, "typeSlug" | "name" | "slot">): string | null {
  if (p.typeSlug && TYPE_INFO[p.typeSlug]) return p.typeSlug;
  const name = lower(p.name);
  for (const [slug, words] of Object.entries(TYPE_WORDS)) {
    const info = TYPE_INFO[slug];
    if (info && (info.slot === p.slot || (p.slot === "accessory" && ["belt", "bag"].includes(info.slot))) && words.some((w) => name.includes(w))) return slug;
  }
  return p.typeSlug;
}

export function piecesForItem(it: CapsuleItem, pieces: CapsulePiece[]): CapsulePiece[] {
  return pieces.filter((p) => {
    // Mit Arten: genau diese; sonst gleicher Bereich (oder „Sonstiges“, z. B. eigene Kategorie „Kleider“)
    const type = typeOf(p);
    if (it.types.length ? !(type && it.types.includes(type)) : p.slot !== it.slot && p.slot !== "other") return false;
    if (it.names?.length && !it.names.some((n) => lower(p.name).includes(n) || lower(p.categoryLabel).includes(n))) return false;
    // Unbekannte Angaben schließen nichts aus (wie überall in der App)
    if (it.colors && p.primary_color && !it.colors.some((c) => lower(c) === lower(p.primary_color))) return false;
    if (p.formality != null && (p.formality < it.formality[0] - 1 || p.formality > it.formality[1] + 1)) return false;
    if (it.seasons.length && p.seasons.length && !p.seasons.some((s) => (it.seasons as string[]).includes(s))) return false;
    return true;
  });
}

const REASON_WEIGHT: Record<CapsuleReason, number> = { Arbeitsalltag: 3, Basis: 2, Anlass: 1.5, Hobby: 1.5, Stil: 1.5, KI: 2 };

export function matchCapsule(items: CapsuleItem[], pieces: CapsulePiece[], focus: SeasonFocus): CapsuleStatus {
  // Erst die Punkte mit wenigen Kandidaten belegen, damit ein Teil nicht zweimal zählt
  const cands = items.map((it) => ({ it, list: piecesForItem(it, pieces) }));
  const used = new Set<string>();
  const have = new Map<string, string[]>();
  for (const { it, list } of [...cands].sort((a, b) => a.list.length - b.list.length)) {
    const got: string[] = [];
    for (const p of list) {
      if (got.length >= it.quantity) break;
      if (used.has(p.id)) continue;
      used.add(p.id);
      got.push(p.id);
    }
    have.set(it.key, got);
  }

  const entries: CapsuleEntry[] = items.map((it) => {
    const got = have.get(it.key) ?? [];
    const missing = Math.max(0, it.quantity - got.length);
    const relevant = isSeasonRelevant(it.seasons, focus);
    const formality = Math.round((it.formality[0] + it.formality[1]) / 2);
    const outfits = missing
      ? countCombinations({ slot: it.slot, categoryLabel: null, primary_color: it.idea.color, formality, seasons: it.seasons }, pieces).count
      : 0;
    const priority =
      REASON_WEIGHT[it.reason] + Math.min(outfits, 12) / 4 + (got.length === 0 ? 1.5 : 0) + (missing / it.quantity) * 0.5 + (relevant ? 0 : -10);
    return { item: it, have: got, missing, relevant, outfits, priority };
  });

  const byPriority = (a: CapsuleEntry, b: CapsuleEntry) => b.priority - a.priority || b.outfits - a.outfits;
  return {
    entries,
    missingNow: entries.filter((e) => e.missing > 0 && e.relevant).sort(byPriority),
    missingLater: entries.filter((e) => e.missing > 0 && !e.relevant).sort(byPriority),
    present: entries.filter((e) => e.missing === 0),
    totalUnits: items.reduce((s, it) => s + it.quantity, 0),
    haveUnits: entries.reduce((s, e) => s + e.have.length, 0),
  };
}

// ---------------------------------------------------------------------------
// KI-Anpassung (optional): Änderungen an der Regel-Liste, geprüft und angewendet
// ---------------------------------------------------------------------------

/** Unterkategorien des Systems → Bereich und Hauptkategorie (aus der Seed-Migration). */
export const TYPE_INFO: Record<string, { slot: Slot; category: string; label: string }> = {
  t_shirts: { slot: "top", category: "tops", label: "T-Shirts" },
  polos: { slot: "top", category: "tops", label: "Poloshirts" },
  shirts: { slot: "top", category: "tops", label: "Hemden/Blusen" },
  sweaters: { slot: "mid_layer", category: "tops", label: "Pullover" },
  knitwear: { slot: "mid_layer", category: "tops", label: "Strickpullover" },
  cardigans: { slot: "mid_layer", category: "tops", label: "Cardigans" },
  sweatshirts: { slot: "mid_layer", category: "tops", label: "Sweatshirts" },
  hoodies: { slot: "mid_layer", category: "tops", label: "Hoodies" },
  turtlenecks: { slot: "mid_layer", category: "tops", label: "Rollkragenpullover" },
  vests: { slot: "mid_layer", category: "tops", label: "Westen" },
  jeans: { slot: "bottom", category: "bottoms", label: "Jeans" },
  chinos: { slot: "bottom", category: "bottoms", label: "Chinos" },
  trousers: { slot: "bottom", category: "bottoms", label: "Stoffhosen" },
  suit_trousers: { slot: "bottom", category: "bottoms", label: "Anzughosen" },
  shorts: { slot: "bottom", category: "bottoms", label: "Shorts" },
  casual_pants: { slot: "bottom", category: "bottoms", label: "Freizeithosen" },
  sport_pants: { slot: "bottom", category: "bottoms", label: "Sporthosen" },
  leather_jackets: { slot: "outerwear", category: "outerwear", label: "Lederjacken" },
  bomber_jackets: { slot: "outerwear", category: "outerwear", label: "Bomberjacken" },
  transition_jackets: { slot: "outerwear", category: "outerwear", label: "Übergangsjacken" },
  winter_jackets: { slot: "outerwear", category: "outerwear", label: "Winterjacken" },
  wool_coats: { slot: "outerwear", category: "outerwear", label: "Wollmäntel" },
  trench_coats: { slot: "outerwear", category: "outerwear", label: "Trenchcoats" },
  sport_coats: { slot: "outerwear", category: "outerwear", label: "Sakkos" },
  blazers: { slot: "outerwear", category: "outerwear", label: "Blazer" },
  sneakers: { slot: "shoes", category: "shoes", label: "Sneaker" },
  chelsea_boots: { slot: "shoes", category: "shoes", label: "Chelsea Boots" },
  boots: { slot: "shoes", category: "shoes", label: "Stiefel" },
  loafers: { slot: "shoes", category: "shoes", label: "Loafer" },
  derbies: { slot: "shoes", category: "shoes", label: "Derby-Schuhe" },
  oxfords: { slot: "shoes", category: "shoes", label: "Oxford-Schuhe" },
  sport_shoes: { slot: "shoes", category: "shoes", label: "Sportschuhe" },
  sandals: { slot: "shoes", category: "shoes", label: "Sandalen" },
  belts: { slot: "belt", category: "accessories", label: "Gürtel" },
  scarves: { slot: "accessory", category: "accessories", label: "Schals" },
  beanies: { slot: "accessory", category: "accessories", label: "Mützen" },
  ties: { slot: "accessory", category: "accessories", label: "Krawatten" },
  bags: { slot: "bag", category: "accessories", label: "Taschen" },
  suits: { slot: "one_piece", category: "suits", label: "Anzüge" },
};
const TYPE_KEYS = Object.keys(TYPE_INFO) as [string, ...string[]];
const SEASON_ENUM = z.enum(["spring", "summer", "autumn", "winter"]);

export const capsuleTuningSchema = z.object({
  remove: z.array(z.object({ key: z.string(), because: z.string() })).max(8),
  quantity: z.array(z.object({ key: z.string(), quantity: z.number().int().min(1).max(6), because: z.string() })).max(10),
  add: z
    .array(
      z.object({
        label: z.string(),
        type: z.enum(TYPE_KEYS),
        color: z.string().nullable(),
        formality: z.number().int().min(1).max(5),
        seasons: z.array(SEASON_ENUM),
        quantity: z.number().int().min(1).max(4),
        because: z.string(),
      }),
    )
    .max(8),
  note: z.string().nullable(),
});
export type CapsuleTuning = z.infer<typeof capsuleTuningSchema>;

const short = (s: string, max: number) => s.replace(/[\r\n<>]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

/** Fachliche Prüfung der KI-Antwort: nur bekannte Schlüssel, keine unbeliebten Farben. */
export function validateTuning(t: CapsuleTuning, base: CapsuleItem[], dislikedColors: string[]): string | null {
  const keys = new Set(base.map((b) => b.key));
  const bad = [...t.remove, ...t.quantity].find((x) => !keys.has(x.key));
  if (bad) return `Unbekannter Eintrag „${bad.key}“ – verwende nur die Schlüssel aus der Liste.`;
  const dis = new Set(dislikedColors.map((c) => c.toLowerCase()));
  const col = t.add.find((a) => a.color && dis.has(a.color.toLowerCase()));
  if (col) return `„${col.color}“ steht bei den unbeliebten Farben – wähle eine andere Farbe.`;
  return null;
}

/** Wendet die geprüften Änderungen an; jede Änderung trägt ihre Begründung. */
export function applyTuning(base: CapsuleItem[], t: CapsuleTuning): CapsuleItem[] {
  const removed = new Set(t.remove.map((r) => r.key));
  const qty = new Map(t.quantity.map((q) => [q.key, q]));
  const out = base
    .filter((b) => !removed.has(b.key))
    .map((b) => {
      const q = qty.get(b.key);
      return q ? { ...b, quantity: q.quantity, because: short(q.because, 60) || b.because } : b;
    });
  t.add.forEach((a, i) => {
    const info = TYPE_INFO[a.type];
    out.push({
      key: `ki_${i}_${a.type}`,
      label: short(a.label, 60) || info.label,
      slot: info.slot,
      types: [a.type],
      colors: a.color ? [a.color] : null,
      formality: [a.formality, a.formality],
      seasons: a.seasons,
      quantity: a.quantity,
      reason: "KI",
      because: short(a.because, 60),
      idea: { color: a.color, category: info.category, subcategory: a.type === "suits" ? null : a.type },
    });
  });
  return out;
}
