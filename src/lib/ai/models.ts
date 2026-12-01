/**
 * Zentrale Modellwahl je KI-Aufgabe (Kostenoptimierung, Anforderung 24).
 *
 * - "extraction": strukturierte Extraktion/Kategorisierung (Produktseiten, Bilder,
 *   Duplikat-Abgleich) – günstiges, schnelles Modell.
 * - "reasoning": Styling-Urteile (Outfit-Generator, Stylist-Chat, Shopping-Analyse,
 *   Packlisten) – leistungsfähigstes Standardmodell.
 *
 * Jede Stufe ist per Umgebungsvariable überschreibbar (AI_MODEL_EXTRACTION,
 * AI_MODEL_REASONING), damit Modelle ohne Codeänderung gewechselt werden können.
 */
export type AiTier = "extraction" | "reasoning" | "image";

export type AiFeature =
  | "image_analysis"
  | "product_import"
  | "categorization"
  | "duplicate_check"
  | "natural_language_search"
  | "outfit_generation"
  | "stylist_chat"
  | "shopping_analysis"
  | "purchase_advice"
  | "feedback_analysis"
  | "packing_list"
  | "stats_insights"
  | "outfit_visualization"
  | "photo_classification"
  | "product_photo"
  | "product_search"
  | "capsule_wardrobe"
  | "capsule_image"
  | "outfit_shopping"
  | "outfit_shopping_search"
  | "piece_search";

export const featureTier: Record<AiFeature, AiTier> = {
  image_analysis: "extraction",
  product_import: "extraction",
  categorization: "extraction",
  duplicate_check: "extraction",
  natural_language_search: "extraction",
  feedback_analysis: "extraction",
  outfit_generation: "reasoning",
  stylist_chat: "reasoning",
  shopping_analysis: "reasoning",
  purchase_advice: "reasoning",
  packing_list: "reasoning",
  stats_insights: "reasoning",
  outfit_visualization: "image",
  photo_classification: "extraction",
  product_photo: "image",
  // Websuche nach Produkten: günstiges Modell, die Ergebnisse werden ohnehin per Import geprüft
  product_search: "extraction",
  // Capsule Wardrobe aus dem Schrank zusammenstellen: Styling-Urteil über den ganzen Schrank → leistungsfähiges Modell
  capsule_wardrobe: "reasoning",
  // Beispielbilder fehlender Capsule-Teile (Gemini, je Bild ca. 0,034 USD)
  capsule_image: "image",
  // Outfit aus neuen Teilen zu einem eigenen Teil planen: Styling-Urteil → leistungsfähiges Modell
  outfit_shopping: "reasoning",
  // Produkte zum geplanten Outfit per Websuche finden: günstiges Modell (wie product_search)
  outfit_shopping_search: "extraction",
  // Einzelnes Teil nach Stilprofil und Beschreibung suchen (Websuche, wie product_search)
  piece_search: "extraction",
};

const defaultModels: Record<AiTier, string> = {
  extraction: "claude-haiku-5-5",
  reasoning: "claude-opus-5-5",
  // Google Gemini (Bilderzeugung) – „Nano Banana 2.1“, laut Google-Doku das empfohlene Arbeitsmodell
  image: "gemini-nano-banana-2.1",
};

export function modelForFeature(feature: AiFeature, env: NodeJS.ProcessEnv = process.env): string {
  const tier = featureTier[feature];
  const override = tier === "extraction" ? env.AI_MODEL_EXTRACTION : tier === "image" ? env.AI_MODEL_IMAGE : env.AI_MODEL_REASONING;
  return override?.trim() || defaultModels[tier];
}
