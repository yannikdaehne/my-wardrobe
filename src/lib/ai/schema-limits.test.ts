import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/db/outfits", () => ({ getPickerItems: vi.fn() }));
vi.mock("./client", () => ({ generateStructured: vi.fn() }));

const { itemAnalysisSchema } = await import("./item-analysis");
const { searchSchema } = await import("./search");
const { learningSchema } = await import("./feedback-learning");
const { generatorOutputSchema } = await import("@/lib/outfits/generator");

/** Zählt Parameter mit Union-Typen (anyOf / Typ-Arrays), wie sie die API für Structured Outputs begrenzt. */
function countUnions(node: unknown): number {
  if (!node || typeof node !== "object") return 0;
  const n = node as Record<string, unknown>;
  let count = Array.isArray(n.anyOf) || Array.isArray(n.oneOf) || Array.isArray(n.type) ? 1 : 0;
  for (const v of Object.values(n)) {
    if (Array.isArray(v)) count += v.reduce((s: number, x) => s + countUnions(x), 0);
    else if (v && typeof v === "object") count += countUnions(v);
  }
  return count;
}

// Grenze der Claude API: höchstens 16 Parameter mit Union-Typen pro Schema (Fehler 400 sonst).
const API_LIMIT = 16;

describe("Structured-Output-Schemata bleiben unter dem API-Limit", () => {
  it.each([
    ["Kleidungsanalyse", itemAnalysisSchema],
    ["KI-Suche", searchSchema],
    ["Lernen aus Feedback", learningSchema],
    ["Outfit-Generator", generatorOutputSchema],
  ])("%s", (_name, schema) => {
    expect(countUnions(z.toJSONSchema(schema as z.ZodType))).toBeLessThanOrEqual(API_LIMIT);
  });
});
