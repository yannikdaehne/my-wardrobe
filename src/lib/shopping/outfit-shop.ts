import { z } from "zod";
import type { Slot } from "@/lib/outfits/slots";
import type { FoundProduct } from "./product-search";
import { departmentMatches, type Gender } from "./product-page";
import { CONFIRMED, REJECTED, type StockStatus } from "./stock";
import { hasTrendName, isTrendShop } from "./host-stats";
import { TYPE_INFO } from "./capsule";

/**
 * „Outfit zum Teil“: Die KI plant zu einem eigenen Teil ein Outfit aus NEUEN Teilen
 * (Stilprofil, Jahreszeit, Anlass) und sucht dazu konkrete Produkte. Hier liegen die
 * reinen Regeln: Schema, fachliche Prüfung und Ergebnis-Typen (unit-getestet).
 */

/** Höchstlänge der freien Beschreibung, wofür das Outfit sein soll. */
export const WISH_MAX = 300;

/** Freitext säubern: eine Zeile, keine spitzen Klammern (Abgrenzung im Prompt), gekürzt; leer → null. */
export function cleanWish(input: string | null | undefined): string | null {
  const s = (input ?? "").replace(/[<>`]/g, " ").replace(/\s+/g, " ").trim().slice(0, WISH_MAX);
  return s || null;
}

const TYPE_KEYS: [string, ...string[]] = ["other", ...Object.keys(TYPE_INFO)];

export const outfitPlanSchema = z.object({
  title: z.string().min(1).max(80),
  idea: z.string().min(1).max(400),
  pieces: z
    .array(
      z.object({
        type: z.enum(TYPE_KEYS),
        label: z.string().min(1).max(60),
        color: z.string().min(1).max(40),
        details: z.string().max(160),
        why: z.string().max(240),
        searchHint: z.string().max(160),
        /** Preisobergrenze für dieses Teil in EUR (nur bei Budget, sonst null) */
        maxPrice: z.number().nullable(),
      }),
    )
    .min(1)
    .max(6),
});
export type OutfitPlan = z.infer<typeof outfitPlanSchema>;
export type PlannedPiece = OutfitPlan["pieces"][number];

/** Art für die gezielte Nachsuche eines Teils: genaue Art, sonst der allgemeine Bereich („slot:…“). */
export function fallbackTypeKey(p: Pick<PlannedPiece, "type">): string {
  if (TYPE_INFO[p.type]) return p.type;
  const slot = pieceSlot(p);
  return ["top", "mid_layer", "bottom", "outerwear", "shoes", "one_piece"].includes(slot) ? `slot:${slot}` : "slot:accessory";
}

/** Beschreibung für die Nachsuche: Bezeichnung, Farbe und Details des geplanten Teils. */
export function fallbackWish(p: Pick<PlannedPiece, "label" | "color" | "details">): string {
  const withColor = p.color && !p.label.toLowerCase().includes(p.color.toLowerCase()) ? `${p.label} in ${p.color}` : p.label;
  return [withColor, p.details].filter(Boolean).join(". ").replace(/\s+/g, " ").trim().slice(0, WISH_MAX);
}

/**
 * Jedes vorgeschlagene Teil braucht ein kaufbares Produkt: Teile ohne geprüften Treffer fallen aus dem Outfit.
 * Gibt die verbleibenden Teile und die Bezeichnungen der entfernten zurück.
 */
export function keepPiecesWithProducts<T extends { label: string; products: unknown[] }>(pieces: T[]): { kept: T[]; dropped: string[] } {
  return { kept: pieces.filter((p) => p.products.length > 0), dropped: pieces.filter((p) => !p.products.length).map((p) => p.label) };
}

/** Bereich eines geplanten Teils („other“ zählt wie ein Accessoire). */
export function pieceSlot(p: Pick<PlannedPiece, "type">): Slot | "other" {
  return TYPE_INFO[p.type]?.slot ?? "other";
}

const MULTI: (Slot | "other")[] = ["accessory", "other"];
/** Sakko/Blazer ist eine eigene Lage: darf zusätzlich zu einem Mantel oder einer Jacke getragen werden. */
const TAILORING = ["sport_coats", "blazers"];
const layerOf = (p: Pick<PlannedPiece, "type">): string => (TAILORING.includes(p.type) ? "tailoring" : pieceSlot(p));

/** Fachliche Prüfung: kein Teil im Bereich der gewählten Teile, keine doppelten Bereiche, keine unbeliebten Farben, Budget eingehalten. */
export function validatePlan(plan: OutfitPlan, anchorSlots: Slot[], dislikedColors: string[], budget: number | null = null): string | null {
  const seen = new Set<string>();
  if (budget != null) {
    if (plan.pieces.some((p) => p.maxPrice == null || p.maxPrice <= 0)) return "Bei einem Budget braucht jedes Teil eine Preisobergrenze (maxPrice).";
    const sum = plan.pieces.reduce((s, p) => s + (p.maxPrice ?? 0), 0);
    if (sum > budget * 1.001) return `Die Preisobergrenzen ergeben zusammen ${Math.round(sum)} €, das Budget ist ${budget} €.`;
  }
  const disliked = dislikedColors.map((c) => c.toLowerCase());
  for (const p of plan.pieces) {
    const slot = pieceSlot(p);
    const layer = layerOf(p);
    // Ein gewählter Mantel schließt ein Sakko nicht aus (und umgekehrt kann das gewählte Teil ein Sakko sein)
    if (anchorSlots.includes(slot as Slot) && !MULTI.includes(slot) && layer !== "tailoring") return `„${p.label}“ ersetzt das gewählte Teil – nur ergänzende Teile vorschlagen.`;
    if (!MULTI.includes(slot)) {
      if (seen.has(layer)) return `Zwei Teile im selben Bereich (${layer}).`;
      seen.add(layer);
    }
    if (disliked.some((d) => p.color.toLowerCase().includes(d))) return `Die Farbe ${p.color} steht auf der Liste der unbeliebten Farben.`;
  }
  // Ganz neues Outfit (nichts gewählt): muss vollständig und tragbar sein
  if (!anchorSlots.length) {
    const slots = new Set(plan.pieces.map(pieceSlot));
    const dressed = slots.has("one_piece") || (slots.has("bottom") && (slots.has("top") || slots.has("mid_layer")));
    if (!dressed || !slots.has("shoes")) return "Ein ganz neues Outfit braucht Oberteil, Hose oder Rock (oder Anzug/Kleid) und Schuhe.";
  }
  return null;
}

/** Suchtreffer je geplantem Teil (nur Links aus den Suchergebnissen). */
/** Gefundenes Produkt mit Prüfung der Produktseite (Erreichbarkeit, Lieferbarkeit, Größe). */
export type ShopProduct = FoundProduct & {
  stock?: StockStatus;
  /** Gesuchte Größe aus dem Stilprofil (null = keine Angabe) */
  wantedSize?: string | null;
  /** Produktbild laut Seite (Vorlage für das Model-Bild) */
  image?: string | null;
  /** Herren/Damen/Unisex laut Seite */
  gender?: Gender | null;
  /** Gespeichertes Vorschaubild im eigenen Speicher (Pfad) bzw. signierte URL zur Anzeige */
  thumbPath?: string | null;
  thumbUrl?: string | null;
  /** Herkunft: Händler-Feed (Katalog) oder Websuche */
  source?: "catalog" | "web";
  /** Produktseite beim Händler ohne Tracking (bei Katalogartikeln; url ist dann der Partnerlink) */
  productUrl?: string | null;
};
export type OutfitPieceResult = PlannedPiece & { products: ShopProduct[] };

/**
 * Nach der Prüfung bleiben nur bestätigte Produktseiten: Ausverkauftes, nicht Erreichbares, falsche Größen,
 * Such-/Kategorieseiten, nicht prüfbare Shops und Artikel der falschen Abteilung (Damen statt Herren …) fallen weg.
 * Bestätigt in der gewünschten Größe steht vorn.
 */
export function rankChecked<T extends { stock?: StockStatus; url?: string; name?: string; gender?: Gender | null }>(
  products: T[],
  max = 3,
  opts: { department?: "men" | "women" | "all" | null } = {},
): { kept: T[]; rejected: number; unverifiable: number; wrongDepartment: number } {
  const unverifiable = products.filter((p) => !p.stock || p.stock === "unknown").length;
  const wrongDepartment = products.filter((p) => p.stock && CONFIRMED.includes(p.stock) && !departmentMatches(p.gender, opts.department ?? null)).length;
  // Derselbe Artikel unter anderer Adresse (Farbparameter, .de/.at): nur einmal – gleicher Name laut Seite
  const seen = new Set<string>();
  const ok = products.filter((p) => {
    if (!p.stock || REJECTED.includes(p.stock) || (p.url && isTrendShop(p.url)) || !departmentMatches(p.gender, opts.department ?? null)) return false;
    const key = (p.name ?? "").toLowerCase().replace(/\s+/g, " ").trim();
    if (key && seen.has(key)) return false;
    if (key) seen.add(key);
    return true;
  });
  // Gewünschte Größe bestätigt zuerst; innerhalb dessen Angebote ohne Trend-Schlagwort im Namen zuerst
  const rank = (p: T) => (p.stock === "size_available" ? 0 : 2) + (p.name && hasTrendName(p.name) ? 1 : 0);
  return { kept: [...ok].sort((a, b) => rank(a) - rank(b)).slice(0, max), rejected: products.length - ok.length, unverifiable, wrongDepartment };
}

export type OutfitShopResult = {
  /** Treffer, die bei der Prüfung aussortiert wurden (ausverkauft, Größe fehlt, Seite weg) */
  rejected?: number;
  /** Teile, für die auch die gezielte Nachsuche kein geprüftes Produkt fand – nicht mehr im Outfit */
  dropped?: string[];
  /** Davon: Shop ließ keine Prüfung zu bzw. Artikel der falschen Abteilung (Damen statt Herren …) */
  unverifiable?: number;
  wrongDepartment?: number;
  title: string;
  idea: string;
  pieces: OutfitPieceResult[];
  note: string | null;
  searches: number;
  discarded: number;
  /** Teile, deren Produkte aus dem Händler-Katalog stammen (ohne Websuche) */
  fromCatalog?: number;
  promptVersion: string;
};

const reportedProduct = z.object({
  name: z.string(),
  brand: z.string().nullable(),
  url: z.string(),
  retailer: z.string(),
  price: z.number().nullable(),
  currency: z.string().nullable(),
  reason: z.string(),
});

/** Meldung der Produktsuche. Tolerant: zu viele Einträge werden gekürzt statt verworfen. */
export const reportOutfitSchema = z.object({
  pieces: z
    .array(
      z.object({
        index: z.number().transform((n) => Math.round(n)),
        products: z.array(reportedProduct).optional().transform((l) => (l ?? []).slice(0, 6)),
      }),
    )
    .transform((l) => l.slice(0, 10)),
  note: z.string().nullable().optional().transform((v) => v ?? null),
});

/** Summe der bekannten Preise; unbekannte Preise werden nicht als 0 gewertet. */
export function outfitPriceRange(pieces: OutfitPieceResult[]): { min: number; complete: boolean } | null {
  let min = 0;
  let complete = true;
  let any = false;
  for (const p of pieces) {
    const prices = p.products.map((x) => x.price).filter((x): x is number => x != null);
    if (!prices.length) {
      complete = false;
      continue;
    }
    any = true;
    min += Math.min(...prices);
  }
  return any ? { min: Math.round(min), complete } : null;
}

/** Gespeichertes Model-Bild zu einem Ergebnis; `shown[i]` = URL des Produkts, das Teil i im Bild zeigt (null = nach Beschreibung). */
export type OutfitShopImage = { path: string; modelType: "male" | "female"; model: string; createdAt: string; shown: (string | null)[] };

/** So liegt ein Ergebnis im Speicher (analysis_cache). */
/** Was die Produktsuche (Schritt 2) braucht – serverseitig beim Plan gespeichert, nie vom Client übernommen. */
export type OutfitSearchContext = { anchors: string[]; searchContext: string[]; department: string; wish: string | null; sizes: Record<string, string>; season?: string };

export type StoredOutfitShopRow = OutfitShopResult & {
  anchors: { itemId: string; slot: Slot }[];
  budget: number | null;
  wish?: string | null;
  image?: OutfitShopImage | null;
  /** „planned“: Plan steht, Produkte werden noch gesucht (Schritt 2) */
  stage?: "planned" | "done";
  ctx?: OutfitSearchContext;
};

/**
 * Treffer an die Preisgrenze anpassen: Produkte mit bekanntem Preis über der Grenze (+10 % Spielraum)
 * fallen weg; ohne Preisangabe bleiben sie (unbekannt ist nicht „zu teuer“), stehen aber hinten.
 */
export function fitToBudget<T extends { price: number | null }>(products: T[], maxPrice: number | null): T[] {
  if (maxPrice == null) return products;
  const ok = products.filter((p) => p.price == null || p.price <= maxPrice * 1.1);
  return [...ok.filter((p) => p.price != null), ...ok.filter((p) => p.price == null)];
}

/** Kurzbeschreibung eines neuen Teils für das Bildmodell. */
export function pieceImageName(p: Pick<PlannedPiece, "label" | "details">): string {
  return [p.label, p.details].filter(Boolean).join(" – ");
}

/** Hauptprodukt eines Teils: das im Bild gezeigte, sonst der erste Treffer. */
export function mainProduct<T extends { url: string }>(products: T[], shownUrl: string | null): T | null {
  return products.find((p) => p.url === shownUrl) ?? products[0] ?? null;
}

/** Gleicher Artikel aus Katalog und Websuche: nur einmal (gleiche Produktseite oder gleicher Name). */
export function mergeProducts<T extends { url: string; name: string; productUrl?: string | null }>(first: T[], second: T[], max: number): T[] {
  const key = (p: T) => {
    try {
      const u = new URL(p.productUrl ?? p.url);
      return `${u.hostname.replace(/^www\./, "")}${u.pathname.replace(/\/+$/, "")}`;
    } catch {
      return p.url;
    }
  };
  const seen = new Set<string>();
  const names = new Set<string>();
  const out: T[] = [];
  for (const p of [...first, ...second]) {
    const name = p.name.toLowerCase().replace(/\s+/g, " ").trim();
    if (seen.has(key(p)) || names.has(name)) continue;
    seen.add(key(p));
    names.add(name);
    out.push(p);
    if (out.length >= max) break;
  }
  return out;
}
