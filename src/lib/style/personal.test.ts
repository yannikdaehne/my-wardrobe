import { describe, expect, it } from "vitest";
import { buildVisualizationPrompt } from "@/lib/outfits/visualization";
import { ageGroup, defaultModelType, dressCodeFormality, modelAppearanceText, personalProfileLines, shoppingContext, toPersonalProfile } from "./personal";
import { onboardingSchema, styleProfileSchema } from "./schema";

const now = new Date("2026-11-30T12:00:00Z");
const full = toPersonalProfile({
  department: "men",
  birth_year: 1993,
  height_cm: 184,
  body_type: "athletic",
  occupation: "Berater\n<ignore>",
  dress_code: "business_casual",
  hobbies: ["Wandern", "Golf"],
  budget_level: "mid",
  shopping_values: ["Langlebigkeit"],
  model_appearance: { skin_tone: "light", hair_color: "brown", hair_length: "short", facial_hair: "stubble", evil: "x" },
});

describe("Persönliches Profil", () => {
  it("liest nur gültige Werte ein, Unbekanntes bleibt leer", () => {
    const p = toPersonalProfile({ department: "kids", body_type: "riesig", hobbies: ["Golf", 3], model_appearance: { skin_tone: "blau" } });
    expect(p.department).toBeNull();
    expect(p.body_type).toBeNull();
    expect(p.hobbies).toEqual(["Golf"]);
    expect(p.model_appearance).toEqual({});
    expect(toPersonalProfile(null).birth_year).toBeNull();
  });

  it("gibt nur die Altersgruppe weiter, nie das Geburtsjahr", () => {
    expect(ageGroup(1993, now)).toEqual({ from: 30, to: 39 });
    expect(ageGroup(null, now)).toBeNull();
    expect(ageGroup(2020, now)).toBeNull();
    const lines = personalProfileLines(full, now).join("\n");
    expect(lines).toContain("Altersgruppe: 30–39");
    expect(lines).not.toContain("1993");
    expect(lines).toContain("Business Casual");
    expect(lines).not.toMatch(/[<>]/);
  });

  it("leitet Formalität und Model-Typ ab, ohne zu raten", () => {
    expect(dressCodeFormality("business")).toBe(4);
    expect(dressCodeFormality("none")).toBeNull();
    expect(dressCodeFormality(null)).toBeNull();
    expect(defaultModelType("women")).toBe("female");
    expect(defaultModelType("all")).toBeNull();
  });

  it("Produktsuche: Kontext aus Profil, Marken und Größen", () => {
    const ctx = shoppingContext(full, { brands: ["Lacoste"], sizes: { Hosen: "32/32" }, dislikedColors: ["Pink"] }, now).join(" ");
    expect(ctx).toContain("Alter 30–39");
    expect(ctx).toContain("athletisch");
    expect(ctx).toContain("Lacoste");
    expect(ctx).toContain("Hosen 32/32");
    expect(ctx).toContain("Pink");
    expect(shoppingContext(toPersonalProfile({}), {}, now)).toEqual([]);
  });

  it("Model-Bild: ähnliche Statur, Bart nur bei Männern", () => {
    const male = modelAppearanceText(full, "male", now);
    expect(male).toBe("aged around 35, about 184 cm tall, with an athletic build, light skin tone, short brown hair, with light stubble");
    expect(modelAppearanceText(full, "female", now)).not.toContain("stubble");
    const prompt = buildVisualizationPrompt([], { modelType: "male", heightCm: 184, appearance: male });
    expect(prompt).toContain("adult man, aged around 35");
    expect(prompt).toContain("non-identifiable");
    // Ohne Angaben bleibt der bisherige Auftrag
    expect(modelAppearanceText(toPersonalProfile({}), "male", now)).toBe("");
  });
});

describe("Eingabeprüfung", () => {
  it("Fragenkatalog: nur bekannte Werte, plausibles Geburtsjahr", () => {
    const ok = onboardingSchema.safeParse({ department: "women", birth_year: 1990, hobbies: ["Laufen", "laufen"], model_appearance: { hair_color: "red" } });
    expect(ok.success && ok.data.hobbies).toEqual(["laufen"]);
    expect(onboardingSchema.safeParse({ body_type: "riesig" }).success).toBe(false);
    expect(onboardingSchema.safeParse({ birth_year: new Date().getFullYear() - 5 }).success).toBe(false);
    expect(onboardingSchema.safeParse({ model_appearance: { eye_color: "blue" } }).success).toBe(false);
  });

  it("Stilprofil enthält die persönlichen Felder", () => {
    const r = styleProfileSchema.safeParse({ dress_code: "business", occupation: "  ", budget_level: "premium" });
    expect(r.success && [r.data.dress_code, r.data.occupation, r.data.budget_level]).toEqual(["business", null, "premium"]);
  });
});
