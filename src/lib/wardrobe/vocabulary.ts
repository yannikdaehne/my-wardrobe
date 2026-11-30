/**
 * Einheitliches Vokabular für Kleidungseigenschaften. Die KI ordnet Werte diesen
 * Begriffen zu, damit Filter und Statistiken konsistent bleiben. Freitext bleibt
 * überall möglich (z. B. Farbton „Mitternachtsblau“ zusätzlich zur Hauptfarbe „Navy“).
 */

export const STYLES = {
  casual: "Casual",
  smart_casual: "Smart Casual",
  business_casual: "Business Casual",
  business_formal: "Business Formal",
  classic_menswear: "Classic Menswear",
  old_money: "Old Money",
  minimalist: "Minimalistisch",
  preppy: "Preppy",
  sporty: "Sportlich",
  streetwear: "Streetwear",
  elegant: "Elegant",
  timeless: "Zeitlos",
} as const;
export type StyleKey = keyof typeof STYLES;
export const STYLE_KEYS = Object.keys(STYLES) as StyleKey[];

export const SEASONS = { spring: "Frühling", summer: "Sommer", autumn: "Herbst", winter: "Winter" } as const;
export type SeasonKey = keyof typeof SEASONS;
export const SEASON_KEYS = Object.keys(SEASONS) as SeasonKey[];

export const FORMALITY = {
  1: "Sehr leger",
  2: "Leger",
  3: "Smart",
  4: "Formell",
  5: "Sehr formell",
} as const;

export const CONDITIONS = {
  new: "Neu",
  very_good: "Sehr gut",
  good: "Gut",
  worn: "Getragen",
  damaged: "Beschädigt",
} as const;
export type ConditionKey = keyof typeof CONDITIONS;

export const STATUSES = {
  available: "Verfügbar",
  laundry: "In der Wäsche",
  dry_cleaning: "In der Reinigung",
  lent: "Verliehen",
  stored: "Eingelagert",
  unavailable: "Nicht verfügbar",
  archived: "Archiviert",
} as const;
export type StatusKey = keyof typeof STATUSES;
export const STATUS_KEYS = Object.keys(STATUSES) as StatusKey[];

/** Kanonische Hauptfarben mit Farbmuster für die Anzeige. */
export const COLORS: Record<string, string> = {
  Schwarz: "#151515",
  Anthrazit: "#3b3b3d",
  Grau: "#8d8d8f",
  Hellgrau: "#c9c9c9",
  Weiß: "#fbfbf8",
  Creme: "#efe6d2",
  Beige: "#d6c4a6",
  Sand: "#c8b48e",
  Camel: "#b48a5a",
  Braun: "#6b4a32",
  Dunkelbraun: "#3f2b1f",
  Khaki: "#a39a73",
  Oliv: "#5f6340",
  Grün: "#3f6b4b",
  Navy: "#1f2a44",
  Blau: "#2f5d9b",
  Hellblau: "#a9c3df",
  Petrol: "#1f5c63",
  Bordeaux: "#5e1f2a",
  Rot: "#b0302c",
  Rosa: "#e3b4b8",
  Orange: "#d9772f",
  Gelb: "#e2c04a",
  Lila: "#5f4a7a",
  Silber: "#b9bcc0",
  Gold: "#c2a04f",
  Mehrfarbig: "conic-gradient(#b0302c, #e2c04a, #3f6b4b, #2f5d9b, #b0302c)",
};
export const COLOR_NAMES = Object.keys(COLORS);

export const PATTERNS = [
  "Uni", "Gestreift", "Nadelstreifen", "Kariert", "Glencheck", "Hahnentritt", "Fischgrat", "Gepunktet",
  "Floral", "Paisley", "Camouflage", "Melange", "Strukturiert", "Print", "Logo",
];

export const FITS = ["Slim", "Regular", "Relaxed", "Oversize", "Tapered", "Straight", "Wide", "Skinny", "Loose", "Tailored"];

export const MATERIAL_SUGGESTIONS = [
  "Baumwolle", "Leinen", "Wolle", "Merinowolle", "Kaschmir", "Seide", "Denim", "Leder", "Wildleder",
  "Polyester", "Viskose", "Elasthan", "Nylon", "Cord", "Flanell", "Tweed", "Jersey", "Fleece", "Daunen", "Canvas",
];

export const OCCASION_SUGGESTIONS = [
  "Büro", "Business-Meeting", "Freizeit", "Wochenende", "Restaurant", "Date", "Party", "Hochzeit",
  "Theater", "Reise", "Urlaub", "Sport", "Outdoor", "Zuhause", "Feiertag",
];

export const SLOTS = {
  top: "Oberteil",
  mid_layer: "Zwischenschicht",
  bottom: "Hose",
  outerwear: "Jacke/Mantel",
  shoes: "Schuhe",
  belt: "Gürtel",
  watch: "Uhr",
  accessory: "Accessoire",
  bag: "Tasche",
  one_piece: "Anzug/Einteiler",
  underwear: "Unterwäsche",
  socks: "Socken",
  other: "Sonstiges",
} as const;

/** Hilfsfunktion für Anzeige-Labels mit Rückfall auf den Rohwert. */
export function labelFor<T extends Record<string, string>>(map: T, key: string | null | undefined): string {
  if (!key) return "—";
  return (map as Record<string, string>)[key] ?? key;
}
