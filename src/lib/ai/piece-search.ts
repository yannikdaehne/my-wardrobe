import "server-only";
import type { PieceSearchResult, PieceType } from "@/lib/shopping/piece-finder";
import { fitToBudget, mergeProducts, rankChecked, type ShopProduct } from "@/lib/shopping/outfit-shop";
import { matchSearchUrl, sanitizeProducts } from "@/lib/shopping/product-search";
import { departmentKey, genderOfText, pieceKeywords } from "@/lib/shopping/product-page";
import { productsFromListings, verifyAll } from "@/lib/shopping/verify-products";
import { recordShopChecks, shopHintsForPrompt } from "@/lib/db/shop-hosts";
import { saveThumbs } from "@/lib/db/shop-thumbs";
import { searchCatalog } from "@/lib/db/catalog";
import { PRODUCT_REPORT_TOOL, productReportSchema, runWebSearchReport } from "./product-search";
import { PIECE_SEARCH_PROMPT_VERSION, PIECE_SEARCH_SYSTEM } from "./prompts/piece-search";

const MAX_SHOWN = 5;
/** So viele passende Katalogtreffer machen die Websuche überflüssig. */
const CATALOG_ENOUGH = 3;

export type PieceSearchInput = {
  userId: string;
  type: PieceType;
  wish: string | null;
  budget: number | null;
  wantedSize: string | null;
  department: string;
  season: string;
  profileLines: string[];
  searchContext: string[];
  owned: string[];
  /** Vorschaubilder speichern (Ergebnisfenster); bei der Nachsuche im Outfit nicht nötig */
  withThumbs?: boolean;
  maxShown?: number;
};

/**
 * Einzelnes Teil finden. Zuerst im Händler-Katalog (Partner-Feeds, kostenlos, in Sekunden): Reichen die passenden
 * Treffer, entfällt die Websuche. Sonst Websuche (ca. 0,04–0,07 USD) mit Stilprofil, Beschreibung und Besitz,
 * dann jede Produktseite prüfen (erreichbar, lieferbar, Größe). Nur belegte Links.
 */
export async function searchPiece(input: PieceSearchInput): Promise<PieceSearchResult> {
  const max = input.maxShown ?? MAX_SHOWN;
  const department = departmentKey(input.department);
  const catalog = await searchCatalog({
    typeKey: input.type.key,
    label: input.type.label,
    wish: input.wish,
    department,
    maxPrice: input.budget,
    wantedSize: input.wantedSize,
    limit: max,
  });
  const base = { typeKey: input.type.key, typeLabel: input.type.label, wish: input.wish, budget: input.budget, wantedSize: input.wantedSize, promptVersion: PIECE_SEARCH_PROMPT_VERSION };
  if (catalog.matching >= Math.min(CATALOG_ENOUGH, max)) {
    const products = catalog.products.slice(0, catalog.matching);
    return {
      ...base,
      products: input.withThumbs === false ? products : await saveThumbs(input.userId, products),
      rejected: 0,
      discarded: 0,
      searches: 0,
      fromCatalog: products.length,
      note: null,
    };
  }

  const content = [
    `<art>${input.type.label} (${input.department})</art>`,
    `<wunsch>${input.wish ?? "(leer)"}</wunsch>`,
    `<budget>${input.budget != null ? `höchstens ${input.budget} EUR` : "kein Budget angegeben"}</budget>`,
    `<jahreszeit>${input.season}</jahreszeit>`,
    input.wantedSize ? `<groesse>${input.wantedSize}</groesse>` : "",
    `<stilprofil>\n${[...input.profileLines, ...input.searchContext].join("\n") || "Keine Angaben."}\n</stilprofil>`,
    `<besitz>\n${input.owned.join("\n") || "Keine Teile erfasst."}\n</besitz>`,
    await shopHintsForPrompt(),
  ]
    .filter(Boolean)
    .join("\n\n");
  // Zwei kürzere Suchen gleichzeitig mit verschiedenem Schwerpunkt (statt einer langen nacheinander)
  const focus = [
    "Schwerpunkt dieser Suche: offizielle Markenshops und spezialisierte Händler, bevorzugt die prüfbaren Shops aus <shops>.",
    "Schwerpunkt dieser Suche: große Onlineshops, Kaufhäuser und Markenshops großer Modemarken (z. B. Zalando, Breuninger, Peek & Cloppenburg, Tom Tailor, Gant, s.Oliver) – nicht Otto oder About You, deren Seiten sich nicht prüfen lassen.",
  ];
  const runs = await Promise.allSettled(
    focus.map((f) =>
      runWebSearchReport({
        feature: "piece_search",
        system: PIECE_SEARCH_SYSTEM,
        content: `${content}\n\n${f}`,
        tool: PRODUCT_REPORT_TOOL,
        schema: productReportSchema,
        maxSearches: 4,
        maxTurns: 3,
        maxTokens: 4000,
        nudge: "Melde jetzt die Treffer über report_products (leere Liste, falls nichts Passendes).",
      }),
    ),
  );
  if (runs.every((r) => r.status === "rejected")) throw (runs[0] as PromiseRejectedResult).reason;
  const ok = runs.filter((r): r is PromiseFulfilledResult<Awaited<ReturnType<typeof runWebSearchReport<typeof productReportSchema>>>> => r.status === "fulfilled").map((r) => r.value);
  const run = {
    data: { products: ok.flatMap((r) => r.data.products), note: ok.map((r) => r.data.note).find(Boolean) ?? null },
    seenUrls: ok.flatMap((r) => r.seenUrls),
    searches: ok.reduce((n, r) => n + r.searches, 0),
  };
  const clean = sanitizeProducts(run.data.products, (url) => matchSearchUrl(url, run.seenUrls), 12);
  const candidates = fitToBudget(clean.products, input.budget).slice(0, 12);
  const checks = await verifyAll(candidates.map((p) => ({ url: p.url, wantedSize: input.wantedSize })));
  await recordShopChecks(input.userId, candidates.map((p, i) => ({ url: p.url, status: checks[i].status })));
  const checked: ShopProduct[] = candidates.map((p, i) => ({
    ...p,
    // Name, Preis, Bild und Abteilung laut Produktseite haben Vorrang vor der (ungeprüften) Meldung aus der Suche
    name: checks[i].name ?? p.name,
    price: checks[i].price ?? p.price,
    currency: checks[i].price != null ? (checks[i].currency ?? "EUR") : p.currency,
    stock: checks[i].status,
    wantedSize: input.wantedSize,
    image: checks[i].image,
    gender: checks[i].gender ?? genderOfText(p.name),
  }));
  // Kategorieseiten unter den Treffern: einzelne Produkte daraus prüfen und ergänzen
  const fromListings = await productsFromListings(
    candidates.map((p, i) => ({ url: p.url, check: checks[i] })),
    input.wantedSize,
    pieceKeywords(input.type.label, input.wish),
  );
  await recordShopChecks(input.userId, fromListings.map((p) => ({ url: p.url, status: p.stock ?? "unknown" })));
  checked.push(...fromListings);
  const affordable = fitToBudget(checked, input.budget);
  const ranked = rankChecked(affordable, max, { department });
  // Passende Katalogtreffer zuerst, dann geprüfte Websuche, übrige Katalogtreffer nur zum Auffüllen
  const merged = mergeProducts(
    [...catalog.products.slice(0, catalog.matching), ...ranked.kept.map((p) => ({ ...p, source: "web" as const }))],
    catalog.products.slice(catalog.matching),
    max,
  );
  // Vorschaubilder für das Ergebnisfenster (eigener Speicher; fremde Bilder blockiert die CSP)
  const withThumbs = input.withThumbs === false ? merged : await saveThumbs(input.userId, merged);
  return {
    ...base,
    products: withThumbs,
    fromCatalog: withThumbs.filter((p) => p.source === "catalog").length,
    rejected: ranked.rejected + (checked.length - affordable.length) + (clean.products.length - candidates.length),
    discarded: clean.discarded,
    unverifiable: ranked.unverifiable,
    wrongDepartment: ranked.wrongDepartment,
    searches: run.searches,
    note: run.data.note?.slice(0, 400) ?? null,
  };
}
