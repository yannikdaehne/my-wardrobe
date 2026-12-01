import "server-only";
import type { PieceSearchResult, PieceType } from "@/lib/shopping/piece-finder";
import { fitToBudget, rankChecked, type ShopProduct } from "@/lib/shopping/outfit-shop";
import { matchSearchUrl, sanitizeProducts } from "@/lib/shopping/product-search";
import { verifyAll } from "@/lib/shopping/verify-products";
import { recordShopChecks, shopHintsForPrompt } from "@/lib/db/shop-hosts";
import { saveThumbs } from "@/lib/db/shop-thumbs";
import { PRODUCT_REPORT_TOOL, productReportSchema, runWebSearchReport } from "./product-search";
import { PIECE_SEARCH_PROMPT_VERSION, PIECE_SEARCH_SYSTEM } from "./prompts/piece-search";

const MAX_SHOWN = 5;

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
};

/**
 * Einzelnes Teil finden (ca. 0,04–0,07 USD): Websuche mit Stilprofil, Beschreibung und Besitz,
 * dann jede Produktseite prüfen (erreichbar, lieferbar, Größe). Nur belegte Links.
 */
export async function searchPiece(input: PieceSearchInput): Promise<PieceSearchResult> {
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
  const run = await runWebSearchReport({
    feature: "piece_search",
    system: PIECE_SEARCH_SYSTEM,
    content,
    tool: PRODUCT_REPORT_TOOL,
    schema: productReportSchema,
    maxSearches: 8,
    maxTurns: 4,
    maxTokens: 5000,
    nudge: "Melde jetzt die Treffer über report_products (leere Liste, falls nichts Passendes).",
  });
  const clean = sanitizeProducts(run.data.products, (url) => matchSearchUrl(url, run.seenUrls), 12);
  const candidates = fitToBudget(clean.products, input.budget).slice(0, 12);
  const checks = await verifyAll(candidates.map((p) => ({ url: p.url, wantedSize: input.wantedSize })));
  await recordShopChecks(input.userId, candidates.map((p, i) => ({ url: p.url, status: checks[i].status })));
  const checked: ShopProduct[] = candidates.map((p, i) => ({
    ...p,
    // Preis laut Produktseite hat Vorrang vor dem (ungeprüften) Preis aus dem Suchergebnis
    price: checks[i].price ?? p.price,
    currency: checks[i].price != null ? (checks[i].currency ?? "EUR") : p.currency,
    stock: checks[i].status,
    wantedSize: input.wantedSize,
    image: checks[i].image,
  }));
  const affordable = fitToBudget(checked, input.budget);
  const ranked = rankChecked(affordable, MAX_SHOWN);
  // Vorschaubilder für das Ergebnisfenster (eigener Speicher; fremde Bilder blockiert die CSP)
  const withThumbs = await saveThumbs(input.userId, ranked.kept);
  return {
    typeKey: input.type.key,
    typeLabel: input.type.label,
    wish: input.wish,
    budget: input.budget,
    wantedSize: input.wantedSize,
    products: withThumbs,
    rejected: ranked.rejected + (checked.length - affordable.length) + (clean.products.length - candidates.length),
    discarded: clean.discarded,
    searches: run.searches,
    note: run.data.note?.slice(0, 400) ?? null,
    promptVersion: PIECE_SEARCH_PROMPT_VERSION,
  };
}
