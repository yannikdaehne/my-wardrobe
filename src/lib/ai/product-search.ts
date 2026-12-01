import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { beginAiCall, logUsage } from "./client";
import type { AiFeature } from "./models";
import { AiError } from "./errors";
import { WEB_SEARCH_USD_PER_REQUEST } from "./pricing";
import { PRODUCT_SEARCH_PROMPT_VERSION, PRODUCT_SEARCH_SYSTEM } from "./prompts/product-search";
import { type FoundProduct, matchSearchUrl, sanitizeProducts } from "@/lib/shopping/product-search";

/**
 * Produktsuche über die Websuche von Claude (Server-Tool, ca. 0,01 USD je Suche + Tokens).
 * Claude sucht und meldet Treffer über das strikte Tool `report_products`. Übernommen werden
 * nur Links, die tatsächlich in den Suchergebnissen vorkamen – erfundene Links fallen heraus.
 * Preise stammen aus den Suchergebnissen und sind ausdrücklich ungeprüft; verbindliche Daten
 * liefert erst die Kaufberatung (Import der Produktseite).
 */

const MAX_SEARCHES = 4;
const MAX_TURNS = 3;

export const productReportSchema = z.object({
  products: z
    .array(
      z.object({
        name: z.string(),
        brand: z.string().nullable(),
        url: z.string(),
        retailer: z.string(),
        price: z.number().nullable(),
        currency: z.string().nullable(),
        reason: z.string(),
      }),
    )
    // Tolerant: fehlende Liste = keine Treffer; zu viele werden gekürzt statt die Meldung zu verwerfen
    .optional()
    .transform((l) => (l ?? []).slice(0, 12)),
  note: z.string().nullable().optional().transform((v) => v ?? null),
});

export const PRODUCT_REPORT_TOOL: Anthropic.Tool = {
  name: "report_products",
  description: "Meldet die gefundenen Produkte. Nur Produktseiten aus den Suchergebnissen, Links exakt wie im Suchergebnis.",
  strict: true,
  input_schema: {
    type: "object",
    additionalProperties: false,
    required: ["products", "note"],
    properties: {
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
            reason: { type: "string", description: "Ein Satz, warum es zur Anfrage passt" },
          },
        },
      },
      note: { type: ["string", "null"], description: "Hinweis, falls nichts Passendes gefunden wurde" },
    },
  },
};

export type ProductSearchResult = {
  products: FoundProduct[];
  /** Vom Modell gemeldete, aber nicht in den Suchergebnissen belegte Treffer (verworfen) */
  discarded: number;
  queries: string[];
  searches: number;
  note: string | null;
  promptVersion: string;
};

export async function searchProducts(request: string, profile: string[] = []): Promise<ProductSearchResult> {
  const profileBlock = profile.length ? `\n<profil>\n${profile.join("\n")}\n</profil>` : "";
  const run = await runWebSearchReport({
    feature: "product_search",
    system: PRODUCT_SEARCH_SYSTEM,
    content: `<anfrage>\n${request}\n</anfrage>${profileBlock}`,
    tool: PRODUCT_REPORT_TOOL,
    schema: productReportSchema,
    maxSearches: MAX_SEARCHES,
    nudge: "Melde jetzt die Treffer über report_products (leere Liste, falls nichts Passendes).",
  });
  const { products, discarded } = sanitizeProducts(run.data.products, (url) => matchSearchUrl(url, run.seenUrls));
  return { products, discarded, queries: run.queries, searches: run.searches, note: run.data.note?.slice(0, 400) ?? null, promptVersion: PRODUCT_SEARCH_PROMPT_VERSION };
}

/**
 * Gemeinsame Schleife für Websuche + Meldung über ein striktes Tool. Liefert die geprüfte
 * Meldung und alle URLs, die tatsächlich in Suchergebnissen vorkamen (zum Abgleich der Links).
 */
export async function runWebSearchReport<S extends z.ZodType>(opts: {
  feature: AiFeature;
  system: string;
  content: string;
  tool: Anthropic.Tool;
  schema: S;
  maxSearches: number;
  maxTurns?: number;
  maxTokens?: number;
  nudge: string;
}): Promise<{ data: z.infer<S>; seenUrls: string[]; queries: string[]; searches: number }> {
  const { user, client, model } = await beginAiCall(opts.feature);
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: opts.content }];
  const seenUrls: string[] = [];
  const queries: string[] = [];
  const usage = { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } as Anthropic.Usage;
  let searches = 0;
  let searchError: string | null = null;
  const started = Date.now();
  let requestId: string | null = null;

  const log = (status: "success" | "error" | "refused") =>
    logUsage({ userId: user.id, feature: opts.feature, model, usage, status, requestId, durationMs: Date.now() - started, extraCostUsd: searches * WEB_SEARCH_USD_PER_REQUEST });

  try {
    for (let turn = 0; turn < (opts.maxTurns ?? MAX_TURNS); turn++) {
      const response = await client.messages.create({
        model,
        max_tokens: opts.maxTokens ?? 3000,
        system: opts.system,
        messages,
        tools: [
          { type: "web_search_20250305", name: "web_search", max_uses: opts.maxSearches, user_location: { type: "approximate", country: "DE", timezone: "Europe/Berlin" } },
          opts.tool,
        ],
        tool_choice: { type: "auto" },
      });
      requestId = (response as { _request_id?: string | null })._request_id ?? requestId;
      usage.input_tokens += response.usage.input_tokens;
      usage.output_tokens += response.usage.output_tokens;
      usage.cache_read_input_tokens = (usage.cache_read_input_tokens ?? 0) + (response.usage.cache_read_input_tokens ?? 0);
      usage.cache_creation_input_tokens = (usage.cache_creation_input_tokens ?? 0) + (response.usage.cache_creation_input_tokens ?? 0);
      searches += response.usage.server_tool_use?.web_search_requests ?? 0;

      for (const block of response.content) {
        if (block.type === "server_tool_use" && block.name === "web_search") {
          const q = (block.input as { query?: unknown })?.query;
          if (typeof q === "string") queries.push(q.slice(0, 200));
        }
        if (block.type === "web_search_tool_result") {
          if (Array.isArray(block.content)) seenUrls.push(...block.content.map((r) => r.url));
          else searchError = block.content.error_code;
        }
      }

      if (response.stop_reason === "refusal") {
        await log("refused");
        throw new AiError("refused");
      }
      const report = response.content.find((b): b is Anthropic.ToolUseBlock => b.type === "tool_use" && b.name === opts.tool.name);
      if (report) {
        const parsed = opts.schema.safeParse(report.input);
        if (!parsed.success) {
          console.error(`[${opts.feature}] Meldung ungültig`, parsed.error.issues.slice(0, 5).map((i) => `${i.path.join(".")}: ${i.message}`));
          await log("error");
          throw new AiError("invalid_output");
        }
        await log("success");
        return { data: parsed.data, seenUrls, queries, searches };
      }

      // pause_turn: Serverschleife fortsetzen; end_turn ohne Meldung: einmal ausdrücklich um die Meldung bitten
      messages.push({ role: "assistant", content: response.content });
      if (response.stop_reason !== "pause_turn") messages.push({ role: "user", content: opts.nudge });
    }
  } catch (err) {
    if (err instanceof AiError) throw err;
    await log("error");
    if (err instanceof Anthropic.RateLimitError) throw new AiError("rate_limited");
    if (err instanceof Anthropic.APIError) {
      console.error(`[${opts.feature}]`, err.status, err.message);
      if (err.status === 400 && /web.?search/i.test(err.message)) {
        throw new AiError("not_configured", "Die Websuche ist im Anthropic-Konto nicht freigeschaltet (Claude Console → Einstellungen → Websuche aktivieren).");
      }
      throw new AiError("provider_error");
    }
    throw err;
  }
  await log("error");
  if (searchError) throw new AiError("provider_error", `Die Websuche ist gerade nicht verfügbar (${searchError}). Bitte später erneut versuchen.`);
  throw new AiError("invalid_output", "Die Suche lieferte kein verwertbares Ergebnis.");
}
