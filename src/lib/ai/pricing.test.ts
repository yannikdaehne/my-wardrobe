import { describe, expect, it } from "vitest";
import { estimateCostUsd } from "./pricing";
import { modelForFeature } from "./models";

describe("estimateCostUsd", () => {
  it("rechnet Tokenpreise pro Million", () => {
    expect(estimateCostUsd("claude-opus-5-5", { inputTokens: 1_000_000, outputTokens: 0 })).toBe(4);
    expect(estimateCostUsd("claude-haiku-5-5", { inputTokens: 10_000, outputTokens: 2_000 })).toBe(0.002);
  });
  it("schätzt unbekannte Modelle konservativ", () => {
    expect(estimateCostUsd("unknown-model", { inputTokens: 1_000_000, outputTokens: 0 })).toBe(8);
  });
});

describe("modelForFeature", () => {
  it("wählt das Modell nach Aufgabenstufe", () => {
    expect(modelForFeature("image_analysis", {} as NodeJS.ProcessEnv)).toBe("claude-haiku-5-5");
    expect(modelForFeature("outfit_generation", {} as NodeJS.ProcessEnv)).toBe("claude-opus-5-5");
  });
  it("respektiert Überschreibungen per Umgebungsvariable", () => {
    expect(
      modelForFeature("stylist_chat", { AI_MODEL_REASONING: "claude-sonnet-5-5" } as unknown as NodeJS.ProcessEnv),
    ).toBe("claude-sonnet-5-5");
  });
});
