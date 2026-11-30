import { de, type Dictionary } from "./de";

export const locales = ["de"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "de";

const dictionaries: Record<Locale, Dictionary> = { de };

export function getDictionary(locale: Locale = defaultLocale): Dictionary {
  return dictionaries[locale] ?? dictionaries[defaultLocale];
}

/** Aktuell feste Standardsprache; später aus user_settings.locale. */
export const t = getDictionary(defaultLocale);
