import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";
import { requireUser } from "@/lib/auth";
import { getServerEnv } from "@/lib/env.server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getAiBudgetStatus } from "./budget";
import { AiError } from "./errors";
import { type AiFeature, featureTier, modelForFeature } from "./models";
import { estimateCostUsd, estimateImageCostUsd } from "./pricing";

/**
 * Zentrale, anbieterneutrale Schnittstelle für strukturierte KI-Aufrufe.
 * Ablauf: Anmeldung → Kostenlimit → Ratenlimit → Aufruf → Zod-Validierung
 * (eine Wiederholung bei ungültiger Ausgabe) → Protokoll in ai_usage.
 * Weitere Anbieter können hier ergänzt werden, ohne Aufrufer zu ändern.
 */

let anthropic: Anthropic | null = null;
export function getAnthropic(): Anthropic {
  const { ANTHROPIC_API_KEY } = getServerEnv();
  if (!ANTHROPIC_API_KEY) throw new AiError("not_configured");
  anthropic ??= new Anthropic({ apiKey: ANTHROPIC_API_KEY, maxRetries: 2, timeout: 90_000 });
  return anthropic;
}

export function isAiConfigured(): boolean {
  const env = getServerEnv();
  return Boolean(env.ANTHROPIC_API_KEY && env.SUPABASE_SECRET_KEY);
}

/** Anfragen pro Minute / pro Tag je Aufgabenstufe. */
const RATE_LIMITS = {
  extraction: { perMinute: 30, perDay: 600 },
  reasoning: { perMinute: 8, perDay: 200 },
  image: { perMinute: 12, perDay: 60 },
} as const;

/** Strengere Grenzen für einzelne, teurere Funktionen */
const FEATURE_LIMITS: Partial<Record<AiFeature, { perMinute: number; perDay: number }>> = {
  product_search: { perMinute: 4, perDay: 40 },
  capsule_wardrobe: { perMinute: 2, perDay: 10 },
  // Bis zu 12 Bilder je Capsule auf einmal
  capsule_image: { perMinute: 14, perDay: 60 },
  outfit_shopping: { perMinute: 3, perDay: 20 },
  outfit_shopping_search: { perMinute: 3, perDay: 20 },
  // Je Suche zwei parallele Teilsuchen
  // auch für die Nachsuche fehlender Teile im Outfit (bis zu 4 Teile × 2 Suchen)
  piece_search: { perMinute: 12, perDay: 80 },
};

async function assertRateLimit(feature: AiFeature) {
  const supabase = await createClient();
  const limits = FEATURE_LIMITS[feature] ?? RATE_LIMITS[featureTier[feature]];
  const since = (ms: number) => new Date(Date.now() - ms).toISOString();
  const [minute, day] = await Promise.all([
    supabase.from("ai_usage").select("id", { count: "exact", head: true }).eq("feature", feature).gte("created_at", since(60_000)),
    supabase.from("ai_usage").select("id", { count: "exact", head: true }).eq("feature", feature).gte("created_at", since(86_400_000)),
  ]);
  if ((minute.count ?? 0) >= limits.perMinute || (day.count ?? 0) >= limits.perDay) {
    throw new AiError("rate_limited");
  }
}

export type LogEntry = {
  userId: string;
  feature: AiFeature;
  model: string;
  usage?: Anthropic.Usage;
  status: "success" | "error" | "refused" | "blocked_limit";
  requestId?: string | null;
  durationMs: number;
  /** Zusätzliche Kosten außerhalb der Tokens (z. B. Websuchen) */
  extraCostUsd?: number;
};

export async function logUsage(e: LogEntry) {
  const usage = e.usage;
  const tokens = {
    inputTokens: usage?.input_tokens ?? 0,
    outputTokens: usage?.output_tokens ?? 0,
    cacheReadTokens: usage?.cache_read_input_tokens ?? 0,
    cacheWriteTokens: usage?.cache_creation_input_tokens ?? 0,
  };
  const admin = createAdminClient();
  const { error } = await admin.from("ai_usage").insert({
    user_id: e.userId,
    feature: e.feature,
    provider: "anthropic",
    model: e.model,
    input_tokens: tokens.inputTokens,
    output_tokens: tokens.outputTokens,
    cache_read_tokens: tokens.cacheReadTokens,
    cache_write_tokens: tokens.cacheWriteTokens,
    estimated_cost_usd: Math.round((estimateCostUsd(e.model, tokens) + (e.extraCostUsd ?? 0)) * 1_000_000) / 1_000_000,
    status: e.status,
    request_id: e.requestId ?? null,
    duration_ms: e.durationMs,
  });
  if (error) console.error("[ai] Nutzung konnte nicht protokolliert werden", error.message);
}

/**
 * Gemeinsame Vorprüfung für jede kostenpflichtige KI-Anfrage (auch Streaming/Tools):
 * Anmeldung → Konfiguration → Kostenlimit → Ratenlimit. Liefert Client und Modell.
 */
export async function beginAiCall(feature: AiFeature) {
  const user = await requireUser();
  const client = getAnthropic();
  try {
    createAdminClient();
  } catch {
    throw new AiError("not_configured", "Die KI-Funktionen sind noch nicht eingerichtet (SUPABASE_SECRET_KEY fehlt).");
  }
  const budget = await getAiBudgetStatus();
  if (!budget.enabled) throw new AiError("disabled");
  if (budget.blocked) throw new AiError("budget");
  await assertRateLimit(feature);
  return { user, client, model: modelForFeature(feature) };
}

export function isImageAiConfigured(): boolean {
  const env = getServerEnv();
  return Boolean(env.GEMINI_API_KEY && env.SUPABASE_SECRET_KEY);
}

/** Vorprüfung für kostenpflichtige Bilderzeugung (Gemini): Konfiguration, Kostenlimit, Ratenlimit. */
export async function beginImageCall(feature: AiFeature) {
  const user = await requireUser();
  const { GEMINI_API_KEY } = getServerEnv();
  if (!GEMINI_API_KEY) throw new AiError("not_configured", "Die Bilderzeugung ist noch nicht eingerichtet (GEMINI_API_KEY fehlt).");
  try {
    createAdminClient();
  } catch {
    throw new AiError("not_configured", "Die KI-Funktionen sind noch nicht eingerichtet (SUPABASE_SECRET_KEY fehlt).");
  }
  const budget = await getAiBudgetStatus();
  if (!budget.enabled) throw new AiError("disabled");
  if (budget.blocked) throw new AiError("budget");
  await assertRateLimit(feature);
  return { user, apiKey: GEMINI_API_KEY, model: modelForFeature(feature) };
}

/** Protokolliert eine Bilderzeugung (Abrechnung pro Bild statt pro Token). */
export async function logImageUsage(e: { userId: string; feature: AiFeature; model: string; status: LogEntry["status"]; images: number; durationMs: number; requestId?: string | null }) {
  const admin = createAdminClient();
  const { error } = await admin.from("ai_usage").insert({
    user_id: e.userId,
    feature: e.feature,
    provider: "google",
    model: e.model,
    estimated_cost_usd: e.status === "success" ? estimateImageCostUsd(e.model, e.images) : 0,
    status: e.status,
    request_id: e.requestId ?? null,
    duration_ms: e.durationMs,
  });
  if (error) console.error("[ai] Bildnutzung konnte nicht protokolliert werden", error.message);
}

export type StructuredRequest<S extends z.ZodType> = {
  feature: AiFeature;
  system: string;
  content: Anthropic.ContentBlockParam[];
  schema: S;
  maxTokens?: number;
  effort?: "low" | "medium" | "high";
  /** Zusätzliche fachliche Prüfung nach der Schema-Validierung; gibt Fehlermeldung oder null zurück. */
  validate?: (data: z.infer<S>) => string | null;
};

export async function generateStructured<S extends z.ZodType>(req: StructuredRequest<S>): Promise<z.infer<S>> {
  const { user, client, model } = await beginAiCall(req.feature);
  let messages: Anthropic.MessageParam[] = [{ role: "user", content: req.content }];

  for (let attempt = 0; attempt < 2; attempt++) {
    const started = Date.now();
    let response;
    try {
      response = await client.messages.parse({
        model,
        max_tokens: req.maxTokens ?? 4000,
        system: req.system,
        messages,
        output_config: { format: zodOutputFormat(req.schema), effort: req.effort ?? "low" },
      });
    } catch (err) {
      await logUsage({ userId: user.id, feature: req.feature, model, status: "error", durationMs: Date.now() - started });
      if (err instanceof Anthropic.RateLimitError) throw new AiError("rate_limited");
      if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
        throw new AiError("not_configured", "Der Claude-API-Schlüssel ist ungültig oder nicht berechtigt.");
      }
      if (err instanceof Anthropic.APIError) {
        console.error("[ai] API-Fehler", err.status, err.message);
        throw new AiError("provider_error");
      }
      // Validierungsfehler des Parsers → erneuter Versuch
      if (attempt === 0) continue;
      throw new AiError("invalid_output");
    }

    const durationMs = Date.now() - started;
    const requestId = (response as { _request_id?: string | null })._request_id ?? null;

    if (response.stop_reason === "refusal") {
      await logUsage({ userId: user.id, feature: req.feature, model, usage: response.usage, status: "refused", requestId, durationMs });
      throw new AiError("refused");
    }

    const parsed = response.parsed_output;
    const problem =
      parsed == null
        ? response.stop_reason === "max_tokens"
          ? "Die Antwort wurde abgeschnitten."
          : "Die Antwort entsprach nicht dem Schema."
        : (req.validate?.(parsed) ?? null);

    await logUsage({
      userId: user.id,
      feature: req.feature,
      model,
      usage: response.usage,
      status: problem ? "error" : "success",
      requestId,
      durationMs,
    });

    if (!problem && parsed != null) return parsed;
    console.warn(`[ai] ${req.feature}: Antwort verworfen (${problem}) – ${attempt === 0 ? "zweiter Versuch" : "aufgegeben"}`);

    // Kontrollierte Neugenerierung mit Hinweis auf den Fehler
    // (neue, eigenständige Anfrage statt Verlauf zu bearbeiten)
    messages = [
      {
        role: "user",
        content: [
          ...req.content,
          { type: "text", text: `Hinweis: Ein vorheriger Versuch war ungültig (${problem}). Halte dich exakt an die Vorgaben.` },
        ],
      },
    ];
  }
  throw new AiError("invalid_output");
}
