import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import {
  fallbackTypeKey,
  fallbackWish,
  fitToBudget,
  keepPiecesWithProducts,
  mergeProducts,
  type OutfitPlan,
  type OutfitShopResult,
  outfitPlanSchema,
  pieceSlot,
  rankChecked,
  type ShopProduct,
  reportOutfitSchema,
  validatePlan,
} from "@/lib/shopping/outfit-shop";
import { resolvePieceType } from "@/lib/shopping/piece-finder";
import { TYPE_INFO, typesFor } from "@/lib/shopping/capsule";
import { matchSearchUrl, sanitizeProducts } from "@/lib/shopping/product-search";
import { sizeFieldFor } from "@/lib/shopping/stock";
import { departmentKey, genderOfText, pieceKeywords } from "@/lib/shopping/product-page";
import { productsFromListings, verifyAll } from "@/lib/shopping/verify-products";
import { recordShopChecks, shopHintsForPrompt } from "@/lib/db/shop-hosts";
import { searchCatalog } from "@/lib/db/catalog";
import type { SizeField } from "@/lib/style/schema";
import type { Slot } from "@/lib/outfits/slots";
import { generateStructured } from "./client";
import { searchPiece } from "./piece-search";
import { runWebSearchReport } from "./product-search";
import { OUTFIT_PLAN_SYSTEM, OUTFIT_SEARCH_SYSTEM, OUTFIT_SHOP_PROMPT_VERSION } from "./prompts/outfit-shop";

/**
 * „Outfit zum Teil“ in zwei Schritten:
 * 1. Planen (leistungsfähiges Modell, strukturierte Ausgabe, fachlich geprüft) – ca. 0,02 USD
 * 2. Produkte suchen: zuerst im Händler-Katalog (Partner-Feeds, kostenlos). Nur Teile ohne genügend passende
 *    Katalogtreffer gehen in die Websuche (günstiges Modell + Websuche, nur belegte Links) – ca. 0,05–0,09 USD;
 *    bleibt ein Teil ohne geprüftes Produkt, folgt je Teil eine gezielte Nachsuche (wie „Passendes Teil finden“,
 *    ca. 0,05 USD je Teil). Findet auch sie nichts, fällt das Teil aus dem Outfit: Kein Vorschlag ohne Kauflink.
 */

/** Höchstens so viele Teile werden nachgesucht (Kosten und Laufzeit begrenzen). */
const MAX_FALLBACK = 4;
/** Ab so vielen passenden Katalogtreffern braucht ein Teil keine Websuche. */
const CATALOG_ENOUGH = 2;
const PER_PIECE = 3;

const REPORT_TOOL: Anthropic.Tool = {
  name: "report_outfit",
  description: "Meldet je geplantem Teil die gefundenen Produktseiten. Links exakt wie im Suchergebnis.",
  strict: true,
  input_schema: {
    type: "object",
    additionalProperties: false,
    required: ["pieces", "note"],
    properties: {
      pieces: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["index", "products"],
          properties: {
            index: { type: "integer", description: "Nummer des Teils aus <outfit> (ab 0)" },
            products: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: false,
                required: ["name", "brand", "url", "retailer", "price", "currency", "reason"],
                properties: {
                  name: { type: "string", description: "Produktname laut Suchergebnis" },
                  brand: { type: ["string", "null"] },
                  url: { type: "string", description: "Exakte URL der Produktseite aus den Suchergebnissen" },
                  retailer: { type: "string", description: "Shop, z. B. zalando.de" },
                  price: { type: ["number", "null"], description: "Preis nur, wenn er im Suchergebnis steht; sonst null" },
                  currency: { type: ["string", "null"] },
                  reason: { type: "string", description: "Ein Satz, warum es passt" },
                },
              },
            },
          },
        },
      },
      note: { type: ["string", "null"], description: "Hinweis, falls für Teile nichts gefunden wurde" },
    },
  },
};

export type OutfitShopInput = {
  /** Beschreibungen der gewählten eigenen Teile */
  anchors: string[];
  anchorSlots: Slot[];
  /** Obergrenze in EUR für alle neuen Teile zusammen */
  budget: number | null;
  season: string;
  /** Freie Beschreibung, wofür das Outfit sein soll (gesäubert) – hat Vorrang vor dem Stilprofil */
  wish: string | null;
  owned: string[];
  profileLines: string[];
  searchContext: string[];
  department: string;
  dislikedColors: string[];
};

export async function planOutfit(input: OutfitShopInput): Promise<OutfitPlan> {
  const types = typesFor(departmentKey(input.department)).map(([k, v]) => `${k} = ${v.label}`).join(", ");
  const text = [
    `<anker>\n${input.anchors.length ? input.anchors.map((a) => `- ${a}`).join("\n") : "(leer – ganz neues Outfit)"}\n</anker>`,
    `<budget>${input.budget != null ? `${input.budget} EUR für alle neuen Teile zusammen` : "kein Budget angegeben"}</budget>`,
    `<jahreszeit>${input.season}</jahreszeit>`,
    `<wunsch>${input.wish ?? "(leer)"}</wunsch>`,
    `<abteilung>${input.department}</abteilung>`,
    `<arten>\n${types}, other = Sonstiges\n</arten>`,
    `<stilprofil>\n${input.profileLines.join("\n") || "Keine Angaben."}\n</stilprofil>`,
    `<besitz>\n${input.owned.join("\n") || "Keine weiteren Teile erfasst."}\n</besitz>`,
  ].join("\n\n");
  return generateStructured({
    feature: "outfit_shopping",
    system: OUTFIT_PLAN_SYSTEM,
    schema: outfitPlanSchema,
    maxTokens: 2500,
    effort: "medium",
    content: [{ type: "text", text }],
    // Nennt der Wunsch eine sonst unbeliebte Farbe, ist sie für dieses Outfit erlaubt
    validate: (plan) => validatePlan(plan, input.anchorSlots, input.dislikedColors.filter((c) => !input.wish?.toLowerCase().includes(c.toLowerCase())), input.budget),
  });
}

export async function findOutfitProducts(
  plan: OutfitPlan,
  input: Pick<OutfitShopInput, "anchors" | "searchContext" | "department" | "wish"> & { sizes: Partial<Record<SizeField, string>>; userId: string; season?: string },
): Promise<OutfitShopResult> {
  const department = departmentKey(input.department);
  const wantedSizes = plan.pieces.map((p) => {
    const field = sizeFieldFor(pieceSlot(p), p.type);
    return field ? (input.sizes[field]?.trim() || null) : null;
  });
  // 1. Händler-Katalog je Teil (gleichzeitig)
  const catalog = await Promise.all(
    plan.pieces.map((p, i) =>
      searchCatalog({
        typeKey: p.type === "other" ? null : p.type,
        label: p.label,
        color: p.color,
        details: p.details,
        hint: p.searchHint,
        department,
        maxPrice: p.maxPrice,
        wantedSize: wantedSizes[i],
        limit: PER_PIECE,
      }),
    ),
  );
  const covered = catalog.map((c) => c.matching >= CATALOG_ENOUGH);
  // 2. Websuche nur für Teile ohne genügend Katalogtreffer (Nummern in <outfit> ab 0, zurück auf den Plan abgebildet)
  const webIdx = plan.pieces.map((_, i) => i).filter((i) => !covered[i]);
  const lines = webIdx.map((i, j) => {
    const p = plan.pieces[i];
    return `${j}: ${p.label} in ${p.color}. ${p.details}${p.maxPrice != null ? ` Höchstens ${Math.round(p.maxPrice)} €.` : ""} Suchbegriffe: ${p.searchHint}`;
  });
  const content = [
    `<outfit>\n${lines.join("\n")}\n</outfit>`,
    `Abteilung: ${input.department}.${input.anchors.length ? ` Das Outfit wird zu diesen vorhandenen Teilen getragen: ${input.anchors.join("; ")}` : " Alle Teile werden neu gekauft und zusammen getragen."}`,
    input.wish ? `<wunsch>${input.wish}</wunsch>` : "",
    input.searchContext.length ? `<profil>\n${input.searchContext.join("\n")}\n</profil>` : "",
    await shopHintsForPrompt(),
  ]
    .filter(Boolean)
    .join("\n\n");
  const run = !webIdx.length
    ? { data: { pieces: [] as { index: number; products: Parameters<typeof sanitizeProducts>[0] }[], note: null as string | null }, seenUrls: [] as string[], searches: 0 }
    : await runWebSearchReport({
    feature: "outfit_shopping_search",
    system: OUTFIT_SEARCH_SYSTEM,
    content,
    tool: REPORT_TOOL,
    schema: reportOutfitSchema,
    maxSearches: 8,
    maxTurns: 4,
    maxTokens: 6000,
    nudge: "Melde jetzt die Treffer je Teil über report_outfit (leere Listen, wo nichts Passendes gefunden wurde).",
  });
  let discarded = 0;
  // Kandidaten je Teil: nur belegte Links, im Preisrahmen; bis zu 6 werden geprüft
  const candidates = plan.pieces.map((p, i) => {
    const j = webIdx.indexOf(i);
    const reported = j < 0 ? [] : run.data.pieces.filter((r) => r.index === j).flatMap((r) => r.products);
    const clean = sanitizeProducts(reported, (url) => matchSearchUrl(url, run.seenUrls));
    discarded += clean.discarded;
    return { piece: p, wantedSize: wantedSizes[i], products: fitToBudget(clean.products, p.maxPrice).slice(0, 6) };
  });
  // Jede Produktseite abrufen: erreichbar? lieferbar? in der Größe aus dem Stilprofil?
  const jobs = candidates.flatMap((c) => c.products.map((prod) => ({ url: prod.url, wantedSize: c.wantedSize })));
  const checks = await verifyAll(jobs);
  await recordShopChecks(input.userId, jobs.map((j, i) => ({ url: j.url, status: checks[i].status })));
  let k = 0;
  let rejected = 0;
  let unverifiable = 0;
  let wrongDepartment = 0;
  const perPieceChecks = candidates.map((c) => c.products.map(() => checks[k++]));
  // Kategorieseiten unter den Treffern: einzelne Produkte daraus prüfen und dem jeweiligen Teil zuordnen
  const fromListings = await Promise.all(
    candidates.map((c, n) =>
      productsFromListings(
        c.products.map((prod, j) => ({ url: prod.url, check: perPieceChecks[n][j] })),
        c.wantedSize,
        pieceKeywords(c.piece.label, TYPE_INFO[c.piece.type]?.label),
        { perListing: 3, max: 6 },
      ),
    ),
  );
  await recordShopChecks(input.userId, fromListings.flat().map((p) => ({ url: p.url, status: p.stock ?? "unknown" })));
  const pieces = candidates.map((c, n) => {
    const checked: ShopProduct[] = c.products.map((prod, j) => {
      const ch = perPieceChecks[n][j];
      // Name, Preis, Bild und Abteilung laut Produktseite haben Vorrang vor der Meldung aus der Suche
      return {
        ...prod,
        name: ch.name ?? prod.name,
        price: ch.price ?? prod.price,
        currency: ch.price != null ? (ch.currency ?? "EUR") : prod.currency,
        stock: ch.status,
        wantedSize: c.wantedSize,
        image: ch.image,
        gender: ch.gender ?? genderOfText(prod.name),
      };
    });
    checked.push(...fromListings[n]);
    const affordable = fitToBudget(checked, c.piece.maxPrice);
    const r = rankChecked(affordable, PER_PIECE, { department });
    rejected += r.rejected + (checked.length - affordable.length);
    unverifiable += r.unverifiable;
    wrongDepartment += r.wrongDepartment;
    // Passende Katalogtreffer zuerst, dann geprüfte Websuche, übrige Katalogtreffer nur zum Auffüllen
    const cat = catalog[n];
    const products = mergeProducts(
      [...cat.products.slice(0, cat.matching), ...r.kept.map((p) => ({ ...p, source: "web" as const }))],
      cat.products.slice(cat.matching),
      PER_PIECE,
    );
    return { ...c.piece, products, wantedSize: c.wantedSize };
  });

  // Nachsuche: Teile ohne geprüftes Produkt einzeln und gezielt suchen (parallel)
  let searches = run.searches;
  const empty = pieces.map((p, i) => ({ p, i })).filter(({ p }) => !p.products.length).slice(0, MAX_FALLBACK);
  const retries = await Promise.allSettled(
    empty.map(({ p }) => {
      const type = resolvePieceType(fallbackTypeKey(p));
      if (!type) return Promise.reject(new Error("Unbekannte Art"));
      return searchPiece({
        userId: input.userId,
        type,
        wish: fallbackWish(p),
        budget: p.maxPrice != null ? Math.max(10, Math.round(p.maxPrice)) : null,
        wantedSize: p.wantedSize,
        department: input.department,
        season: input.season ?? "",
        profileLines: [],
        searchContext: input.searchContext,
        owned: input.anchors,
        withThumbs: false,
        maxShown: 3,
      });
    }),
  );
  retries.forEach((r, n) => {
    if (r.status !== "fulfilled") {
      console.warn("[outfit-shop] Nachsuche fehlgeschlagen", empty[n].p.label, (r.reason as Error)?.message);
      return;
    }
    searches += r.value.searches;
    rejected += r.value.rejected;
    unverifiable += r.value.unverifiable ?? 0;
    wrongDepartment += r.value.wrongDepartment ?? 0;
    pieces[empty[n].i] = { ...pieces[empty[n].i], products: r.value.products };
  });

  // Kein Vorschlag ohne Kauflink: Teile ohne geprüftes Produkt fallen aus dem Outfit
  const { kept, dropped } = keepPiecesWithProducts(
    pieces.map((p) => {
      const rest: Omit<typeof p, "wantedSize"> & { wantedSize?: unknown } = { ...p };
      delete rest.wantedSize;
      return rest;
    }),
  );
  return {
    title: plan.title,
    idea: plan.idea,
    pieces: kept,
    dropped,
    note: run.data.note?.slice(0, 400) ?? null,
    searches,
    discarded,
    fromCatalog: kept.filter((p) => p.products.some((x) => x.source === "catalog")).length,
    rejected,
    unverifiable,
    wrongDepartment,
    promptVersion: OUTFIT_SHOP_PROMPT_VERSION,
  };
}
