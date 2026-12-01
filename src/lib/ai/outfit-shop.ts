import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { fitToBudget, type OutfitPlan, type OutfitShopResult, outfitPlanSchema, pieceSlot, rankChecked, type ShopProduct, reportOutfitSchema, validatePlan } from "@/lib/shopping/outfit-shop";
import { TYPE_INFO } from "@/lib/shopping/capsule";
import { matchSearchUrl, sanitizeProducts } from "@/lib/shopping/product-search";
import { sizeFieldFor } from "@/lib/shopping/stock";
import { departmentKey, genderOfText } from "@/lib/shopping/product-page";
import { verifyAll } from "@/lib/shopping/verify-products";
import { recordShopChecks, shopHintsForPrompt } from "@/lib/db/shop-hosts";
import type { SizeField } from "@/lib/style/schema";
import type { Slot } from "@/lib/outfits/slots";
import { generateStructured } from "./client";
import { runWebSearchReport } from "./product-search";
import { OUTFIT_PLAN_SYSTEM, OUTFIT_SEARCH_SYSTEM, OUTFIT_SHOP_PROMPT_VERSION } from "./prompts/outfit-shop";

/**
 * „Outfit zum Teil“ in zwei Schritten:
 * 1. Planen (leistungsfähiges Modell, strukturierte Ausgabe, fachlich geprüft) – ca. 0,02 USD
 * 2. Produkte suchen (günstiges Modell + Websuche, nur belegte Links) – ca. 0,05–0,09 USD
 */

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
  const types = Object.entries(TYPE_INFO).map(([k, v]) => `${k} = ${v.label}`).join(", ");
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
  input: Pick<OutfitShopInput, "anchors" | "searchContext" | "department" | "wish"> & { sizes: Partial<Record<SizeField, string>>; userId: string },
): Promise<OutfitShopResult> {
  const lines = plan.pieces.map((p, i) => `${i}: ${p.label} in ${p.color}. ${p.details}${p.maxPrice != null ? ` Höchstens ${Math.round(p.maxPrice)} €.` : ""} Suchbegriffe: ${p.searchHint}`);
  const content = [
    `<outfit>\n${lines.join("\n")}\n</outfit>`,
    `Abteilung: ${input.department}.${input.anchors.length ? ` Das Outfit wird zu diesen vorhandenen Teilen getragen: ${input.anchors.join("; ")}` : " Alle Teile werden neu gekauft und zusammen getragen."}`,
    input.wish ? `<wunsch>${input.wish}</wunsch>` : "",
    input.searchContext.length ? `<profil>\n${input.searchContext.join("\n")}\n</profil>` : "",
    await shopHintsForPrompt(),
  ]
    .filter(Boolean)
    .join("\n\n");
  const run = await runWebSearchReport({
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
    const reported = run.data.pieces.filter((r) => r.index === i).flatMap((r) => r.products);
    const clean = sanitizeProducts(reported, (url) => matchSearchUrl(url, run.seenUrls));
    discarded += clean.discarded;
    const field = sizeFieldFor(pieceSlot(p), p.type);
    const wantedSize = field ? (input.sizes[field]?.trim() || null) : null;
    return { piece: p, wantedSize, products: fitToBudget(clean.products, p.maxPrice).slice(0, 6) };
  });
  // Jede Produktseite abrufen: erreichbar? lieferbar? in der Größe aus dem Stilprofil?
  const jobs = candidates.flatMap((c) => c.products.map((prod) => ({ url: prod.url, wantedSize: c.wantedSize })));
  const checks = await verifyAll(jobs);
  await recordShopChecks(input.userId, jobs.map((j, i) => ({ url: j.url, status: checks[i].status })));
  let k = 0;
  let rejected = 0;
  let unverifiable = 0;
  let wrongDepartment = 0;
  const department = departmentKey(input.department);
  const pieces = candidates.map((c) => {
    const checked: ShopProduct[] = c.products.map((prod) => {
      const ch = checks[k++];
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
    const affordable = fitToBudget(checked, c.piece.maxPrice);
    const r = rankChecked(affordable, 3, { department });
    rejected += r.rejected + (checked.length - affordable.length);
    unverifiable += r.unverifiable;
    wrongDepartment += r.wrongDepartment;
    return { ...c.piece, products: r.kept };
  });
  return {
    title: plan.title,
    idea: plan.idea,
    pieces,
    note: run.data.note?.slice(0, 400) ?? null,
    searches: run.searches,
    discarded,
    rejected,
    unverifiable,
    wrongDepartment,
    promptVersion: OUTFIT_SHOP_PROMPT_VERSION,
  };
}
