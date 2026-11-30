/**
 * Preistabelle (USD pro 1 Mio. Tokens) zur KOSTENSCHÄTZUNG. Stand: 2026-11.
 * Die tatsächliche Abrechnung erfolgt durch Anthropic; diese Werte dienen nur
 * der In-App-Übersicht und dem Kostenlimit. Bei Preisänderungen hier anpassen.
 * Cache-Schreibpreise sind mit dem 1,25-Fachen des Eingabepreises geschätzt.
 */
export type ModelPricing = {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
};

export const modelPricing: Record<string, ModelPricing> = {
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
  "claude-fable-5-2": { input: 8, output: 40, cacheRead: 0.2, cacheWrite: 10 },
};

/** Unbekannte Modelle werden konservativ mit dem teuersten Tarif geschätzt. */
const fallbackPricing: ModelPricing = modelPricing["claude-fable-5-2"];

export type TokenUsage = {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
};

export function estimateCostUsd(model: string, usage: TokenUsage): number {
  const p = modelPricing[model] ?? fallbackPricing;
  const cost =
    (usage.inputTokens * p.input +
      usage.outputTokens * p.output +
      (usage.cacheReadTokens ?? 0) * p.cacheRead +
      (usage.cacheWriteTokens ?? 0) * p.cacheWrite) /
    1_000_000;
  return Math.round(cost * 1_000_000) / 1_000_000;
}

/** Websuche (Claude-Server-Tool): 10 USD pro 1.000 Suchen, zusätzlich zu den Tokens. Stand 2026-11. */
export const WEB_SEARCH_USD_PER_REQUEST = 0.01;

/**
 * Bildmodelle (Google Gemini): USD pro erzeugtem Bild in 1K-Auflösung, Standard-Tarif.
 * Quelle: Gemini-Preisseite, Stand 2026-11. Kein Freikontingent für Bildausgabe.
 */
export const imagePricing: Record<string, number> = {
  "gemini-nano-banana-2.1": 0.0336,
  "gemini-3.1-flash-lite-image": 0.0336,
  "gemini-3.1-flash-image": 0.067,
  "gemini-3-pro-image": 0.134,
  "gemini-2.5-flash-image": 0.039,
};

/** Unbekannte Bildmodelle werden konservativ mit dem teuersten Tarif geschätzt. */
export function estimateImageCostUsd(model: string, images = 1): number {
  const per = imagePricing[model] ?? Math.max(...Object.values(imagePricing));
  return Math.round(per * images * 1_000_000) / 1_000_000;
}
