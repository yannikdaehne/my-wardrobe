import type { ModelType } from "@/lib/outfits/visualization";

/**
 * Persönliches Profil: Wortschatz und reine Hilfsfunktionen (testbar, ohne Datenbank).
 * Aus den Angaben werden nur grobe, für Mode relevante Hinweise abgeleitet: Altersgruppe statt
 * Geburtsjahr, Körperbau statt Gewicht. Fehlende Angaben werden nie geraten.
 */

export const DEPARTMENTS = { men: "Herrenmode", women: "Damenmode", all: "Beides" } as const;
export type Department = keyof typeof DEPARTMENTS;

export const BODY_TYPES = {
  slim: { label: "Schlank", hint: "schmal gebaut" },
  athletic: { label: "Athletisch", hint: "sportlich, breitere Schultern" },
  average: { label: "Durchschnittlich", hint: "weder besonders schmal noch kräftig" },
  broad: { label: "Kräftig", hint: "breit gebaut" },
  full: { label: "Fülliger", hint: "mehr Umfang in der Mitte" },
} as const;
export type BodyType = keyof typeof BODY_TYPES;

export const DRESS_CODES = {
  none: { label: "Kein fester", hint: "Homeoffice, Studium, wechselnd", formality: null },
  casual: { label: "Leger", hint: "Jeans und T-Shirt sind okay", formality: 2 },
  smart_casual: { label: "Smart Casual", hint: "gepflegt, aber ohne Sakko", formality: 3 },
  business_casual: { label: "Business Casual", hint: "Hemd, Chino, gern Sakko", formality: 3 },
  business: { label: "Business", hint: "Anzug oder Kostüm", formality: 4 },
  uniform: { label: "Arbeitskleidung", hint: "Uniform oder Schutzkleidung", formality: null },
} as const;
export type DressCode = keyof typeof DRESS_CODES;

export const BUDGET_LEVELS = {
  budget: { label: "Günstig", hint: "z. B. Hose bis 50 €" },
  mid: { label: "Mittel", hint: "z. B. Hose 50–120 €" },
  premium: { label: "Gehoben", hint: "z. B. Hose 120–250 €" },
  luxury: { label: "Luxus", hint: "z. B. Hose ab 250 €" },
} as const;
export type BudgetLevel = keyof typeof BUDGET_LEVELS;

export const HOBBY_SUGGESTIONS = [
  "Wandern", "Laufen", "Radfahren", "Fitnessstudio", "Golf", "Tennis", "Segeln", "Skifahren", "Reisen",
  "Konzerte", "Essen gehen", "Theater", "Fotografie", "Gartenarbeit", "Hund", "Kinder", "Feiern", "Lesen",
];

export const SHOPPING_VALUES = ["Langlebigkeit", "Nachhaltigkeit", "Komfort", "Preis-Leistung", "Marke", "Pflegeleicht", "Made in Europe", "Second Hand"];

export const SKIN_TONES = { light: "Hell", medium: "Mittel", olive: "Oliv", brown: "Braun", dark: "Dunkel" } as const;
export const HAIR_COLORS = { blond: "Blond", light_brown: "Hellbraun", brown: "Braun", black: "Schwarz", red: "Rot", grey: "Grau", none: "Glatze" } as const;
export const HAIR_LENGTHS = { short: "Kurz", medium: "Mittel", long: "Lang" } as const;
export const FACIAL_HAIR = { none: "Keiner", stubble: "Dreitagebart", beard: "Vollbart" } as const;

export type ModelAppearance = {
  skin_tone?: keyof typeof SKIN_TONES;
  hair_color?: keyof typeof HAIR_COLORS;
  hair_length?: keyof typeof HAIR_LENGTHS;
  facial_hair?: keyof typeof FACIAL_HAIR;
};

export type PersonalProfile = {
  department: Department | null;
  birth_year: number | null;
  height_cm: number | null;
  body_type: BodyType | null;
  occupation: string | null;
  dress_code: DressCode | null;
  hobbies: string[];
  budget_level: BudgetLevel | null;
  shopping_values: string[];
  model_appearance: ModelAppearance;
};

const pick = <T extends object>(obj: T, v: unknown): keyof T | null => (typeof v === "string" && v in obj ? (v as keyof T) : null);
const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

/** Liest die Spalten aus `style_preferences` robust ein (unbekannte Werte → null). */
export function toPersonalProfile(row: Record<string, unknown> | null | undefined): PersonalProfile {
  const r = row ?? {};
  const a = (r.model_appearance && typeof r.model_appearance === "object" ? r.model_appearance : {}) as Record<string, unknown>;
  const appearance: ModelAppearance = {};
  const st = pick(SKIN_TONES, a.skin_tone);
  const hc = pick(HAIR_COLORS, a.hair_color);
  const hl = pick(HAIR_LENGTHS, a.hair_length);
  const fh = pick(FACIAL_HAIR, a.facial_hair);
  if (st) appearance.skin_tone = st;
  if (hc) appearance.hair_color = hc;
  if (hl) appearance.hair_length = hl;
  if (fh) appearance.facial_hair = fh;
  return {
    department: pick(DEPARTMENTS, r.department),
    birth_year: typeof r.birth_year === "number" ? r.birth_year : null,
    height_cm: typeof r.height_cm === "number" ? r.height_cm : null,
    body_type: pick(BODY_TYPES, r.body_type),
    occupation: typeof r.occupation === "string" && r.occupation.trim() ? r.occupation.trim() : null,
    dress_code: pick(DRESS_CODES, r.dress_code),
    hobbies: strings(r.hobbies),
    budget_level: pick(BUDGET_LEVELS, r.budget_level),
    shopping_values: strings(r.shopping_values),
    model_appearance: appearance,
  };
}

/** Altersgruppe in Jahrzehnten (z. B. „30–39“) – genauer wird das Alter nirgends weitergegeben. */
export function ageGroup(birthYear: number | null, now = new Date()): { from: number; to: number } | null {
  if (!birthYear) return null;
  const age = now.getFullYear() - birthYear;
  if (age < 14 || age > 110) return null;
  const from = Math.floor(age / 10) * 10;
  return { from, to: from + 9 };
}

/** Formalität (1–5), die der Arbeitsalltag verlangt – null, wenn nicht ableitbar. */
export const dressCodeFormality = (code: DressCode | null): number | null => (code ? DRESS_CODES[code].formality : null);

/** Hinweis, wenn sich das Model nicht aus dem Stilprofil ergibt. */
export const MODEL_TYPE_MISSING = "Für das Model-Bild fehlt im Stilprofil die Angabe „Herrenmode“ oder „Damenmode“ (unter „Über dich“).";

/** Model im Bild: aus der Mode-Abteilung, bei „Beides“ bzw. ohne Angabe nicht festgelegt. */
export function defaultModelType(department: Department | null): ModelType | null {
  return department === "men" ? "male" : department === "women" ? "female" : null;
}

const clean = (s: string, max = 60) => s.replace(/[\r\n<>"`]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

/** Zeilen für die Prompts von Outfit-Generator und Stylist (Deutsch). */
export function personalProfileLines(p: PersonalProfile, now = new Date()): string[] {
  const lines: string[] = [];
  if (p.department) lines.push(`Kleidung aus: ${DEPARTMENTS[p.department]}`);
  const age = ageGroup(p.birth_year, now);
  if (age) lines.push(`Altersgruppe: ${age.from}–${age.to} Jahre`);
  const body = [p.height_cm ? `${p.height_cm} cm groß` : null, p.body_type ? `Körperbau ${BODY_TYPES[p.body_type].label.toLowerCase()} (${BODY_TYPES[p.body_type].hint})` : null].filter(Boolean);
  if (body.length) lines.push(`Figur: ${body.join(", ")}`);
  if (p.occupation || p.dress_code) {
    const dc = p.dress_code ? `Dresscode ${DRESS_CODES[p.dress_code].label} (${DRESS_CODES[p.dress_code].hint})` : null;
    lines.push(`Beruf: ${[p.occupation ? clean(p.occupation, 100) : null, dc].filter(Boolean).join(", ")}`);
  }
  if (p.hobbies.length) lines.push(`Freizeit und Hobbys: ${p.hobbies.map((h) => clean(h)).join(", ")}`);
  if (p.budget_level) lines.push(`Preisniveau beim Einkaufen: ${BUDGET_LEVELS[p.budget_level].label} (${BUDGET_LEVELS[p.budget_level].hint})`);
  if (p.shopping_values.length) lines.push(`Beim Kauf wichtig: ${p.shopping_values.map((v) => clean(v)).join(", ")}`);
  return lines;
}

/** Kontext für die Produktsuche: nur, was für die Auswahl von Produkten zählt. */
export function shoppingContext(
  p: PersonalProfile,
  extra: { brands?: string[]; shops?: string[]; dislikedColors?: string[]; fitNotes?: string | null; sizes?: Record<string, string> },
  now = new Date(),
): string[] {
  const out: string[] = [];
  const age = ageGroup(p.birth_year, now);
  if (age) out.push(`Alter ${age.from}–${age.to}.`);
  if (p.body_type) out.push(`Körperbau ${BODY_TYPES[p.body_type].label.toLowerCase()} – Schnitte wählen, die dazu passen.`);
  if (extra.fitNotes) out.push(`Passform: ${clean(extra.fitNotes, 200)}.`);
  const sizes = Object.entries(extra.sizes ?? {}).filter(([, v]) => v).map(([k, v]) => `${k} ${clean(v, 20)}`);
  if (sizes.length) out.push(`Größen: ${sizes.join(", ")}.`);
  if (p.dress_code && p.dress_code !== "none") out.push(`Arbeitsalltag: ${DRESS_CODES[p.dress_code].label}${p.occupation ? ` (${clean(p.occupation, 60)})` : ""}.`);
  if (p.hobbies.length) out.push(`Hobbys: ${p.hobbies.slice(0, 8).map((h) => clean(h)).join(", ")} – nur berücksichtigen, wenn es zur Anfrage passt.`);
  if (p.budget_level) out.push(`Preisniveau: ${BUDGET_LEVELS[p.budget_level].label} (${BUDGET_LEVELS[p.budget_level].hint}).`);
  if (p.shopping_values.length) out.push(`Wichtig beim Kauf: ${p.shopping_values.map((v) => clean(v)).join(", ")}.`);
  if (extra.brands?.length) out.push(`Bevorzugte Marken: ${extra.brands.slice(0, 10).map((b) => clean(b)).join(", ")}.`);
  if (extra.shops?.length) out.push(`Bevorzugte Shops: ${extra.shops.slice(0, 8).map((s) => clean(s)).join(", ")}.`);
  if (extra.dislikedColors?.length) out.push(`Diese Farben vermeiden: ${extra.dislikedColors.slice(0, 10).map((c) => clean(c)).join(", ")}.`);
  return out;
}

const BODY_EN: Record<BodyType, string> = {
  slim: "a slim build",
  athletic: "an athletic build",
  average: "an average build",
  broad: "a broad, sturdy build",
  full: "a fuller, heavier build",
};
const SKIN_EN: Record<keyof typeof SKIN_TONES, string> = { light: "light", medium: "medium", olive: "olive", brown: "brown", dark: "dark" };
const HAIR_EN: Record<keyof typeof HAIR_COLORS, string> = { blond: "blond", light_brown: "light brown", brown: "brown", black: "black", red: "red", grey: "grey", none: "" };
const BEARD_EN: Record<keyof typeof FACIAL_HAIR, string> = { none: "clean-shaven", stubble: "with light stubble", beard: "with a full beard" };

/** Beschreibung des KI-Models (Englisch) – ein generischer Mensch mit ähnlicher Statur, nie ein Abbild. */
export function modelAppearanceText(p: PersonalProfile, modelType: ModelType, now = new Date()): string {
  const parts: string[] = [];
  const age = ageGroup(p.birth_year, now);
  if (age) parts.push(`aged around ${age.from + 5}`);
  if (p.height_cm) parts.push(`about ${p.height_cm} cm tall`);
  if (p.body_type) parts.push(`with ${BODY_EN[p.body_type]}`);
  const a = p.model_appearance;
  if (a.skin_tone) parts.push(`${SKIN_EN[a.skin_tone]} skin tone`);
  if (a.hair_color === "none") parts.push("bald");
  else if (a.hair_color || a.hair_length) parts.push(`${[a.hair_length, a.hair_color ? HAIR_EN[a.hair_color] : null].filter(Boolean).join(" ")} hair`);
  if (modelType === "male" && a.facial_hair) parts.push(BEARD_EN[a.facial_hair]);
  return parts.join(", ");
}
