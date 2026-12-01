import type { Slot } from "./slots";
import { SLOT_ORDER } from "./slots";

/**
 * Auftrag an das Bildmodell für „Outfit am KI-Model“. Reine Funktion (testbar).
 * Englisch, weil Bildmodelle damit am zuverlässigsten arbeiten.
 */

export type ModelType = "male" | "female";
export const MODEL_TYPES: Record<ModelType, string> = { male: "Mann", female: "Frau" };

export type VisualizationPiece = {
  slot: Slot;
  name: string;
  primary_color: string | null;
  color_shade: string | null;
  pattern: string | null;
  materials: string[];
  fit: string | null;
  /** Index des Referenzbilds (1-basiert) oder null, wenn kein Bild vorhanden ist */
  imageIndex: number | null;
};

const SLOT_EN: Record<Slot, string> = {
  outerwear: "outer layer (jacket/coat/blazer), worn on top",
  one_piece: "suit or one-piece",
  mid_layer: "mid layer (sweater/knit), worn over the shirt",
  top: "top (shirt/T-shirt/polo)",
  bottom: "trousers",
  belt: "belt",
  shoes: "shoes",
  socks: "socks",
  watch: "watch",
  bag: "bag",
  accessory: "accessory",
  underwear: "underwear",
  other: "item",
};

const clean = (s: string | null | undefined, max = 80) => (s ? s.replace(/[\r\n"`<>]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");

export function buildVisualizationPrompt(
  pieces: VisualizationPiece[],
  /** appearance: englische Beschreibung aus dem Stilprofil (Alter, Statur, Haut, Haare), siehe modelAppearanceText */
  opts: { modelType: ModelType; heightCm: number | null; appearance?: string },
): string {
  const sorted = [...pieces].sort((a, b) => SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot));
  const person = opts.modelType === "female" ? "adult woman" : "adult man";
  const look = opts.appearance ? clean(opts.appearance, 300) : "";
  const height = look ? `, ${look}` : opts.heightCm ? `, about ${opts.heightCm} cm tall` : "";
  const lines = sorted.map((p, i) => {
    const details = [
      clean(p.primary_color) && `colour ${clean(p.color_shade) ? `${clean(p.primary_color)} (${clean(p.color_shade)})` : clean(p.primary_color)}`,
      clean(p.pattern) && `pattern ${clean(p.pattern)}`,
      p.materials.length ? `material ${p.materials.map((m) => clean(m, 30)).join("/")}` : "",
      clean(p.fit) && `fit ${clean(p.fit)}`,
    ].filter(Boolean);
    const ref = p.imageIndex ? `reference image ${p.imageIndex}` : "no reference image – follow the description";
    return `${i + 1}. ${SLOT_EN[p.slot]}: "${clean(p.name, 140)}"${details.length ? ` – ${details.join(", ")}` : ""} (${ref})`;
  });
  const hasShoes = pieces.some((p) => p.slot === "shoes");

  return [
    `Create a photorealistic full-body fashion catalogue photo of a single ${person}${height}, standing in a relaxed, natural pose, facing the camera, on a plain light warm-grey studio background with soft, even lighting.`,
    `The model wears exactly these garments together as one outfit:`,
    ...lines,
    ...(look ? [`The model's build should match the description, so the fit of the garments looks as it would on that person.`] : []),
    `Reproduce every garment faithfully from its reference image: colour, fabric texture, pattern, cut, length and details such as collar, buttons and pockets.`,
    `The reference images may show other people, mannequins, backgrounds or additional items. Use them ONLY for the listed garment. Never copy any person's face, body or identity from them.`,
    `Do not add clothing, accessories, jewellery, bags, hats or glasses that are not listed.${hasShoes ? "" : " If no shoes are listed, choose plain, unobtrusive shoes that match the outfit."}`,
    `Show the whole body from head to toe with the shoes fully visible. The model must be a generic, non-identifiable person. No text, captions, logos or watermarks other than those printed on the garments themselves.`,
  ].join("\n");
}

/** Gehört eine gespeicherte Visualisierung noch zum aktuellen Outfit? */
export function isVisualizationCurrent(savedItemIds: unknown, currentItemIds: string[]): boolean {
  if (!Array.isArray(savedItemIds)) return false;
  const a = [...savedItemIds].map(String).sort().join(",");
  const b = [...currentItemIds].sort().join(",");
  return a === b;
}
