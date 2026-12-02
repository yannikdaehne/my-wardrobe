import "server-only";

/**
 * Anbieterangaben für Impressum und Datenschutzerklärung. Kommen aus Umgebungsvariablen, damit Name und Anschrift
 * nicht im Code stehen. Fehlt eine Pflichtangabe, zeigen die Seiten einen deutlichen Hinweis statt erfundener Daten.
 */
export type LegalInfo = {
  name: string | null;
  street: string | null;
  city: string | null;
  country: string;
  email: string | null;
  phone: string | null;
};

const v = (k: string) => process.env[k]?.trim() || null;

export function getLegalInfo(): LegalInfo & { complete: boolean } {
  const info: LegalInfo = {
    name: v("LEGAL_NAME"),
    street: v("LEGAL_STREET"),
    city: v("LEGAL_CITY"),
    country: v("LEGAL_COUNTRY") ?? "Deutschland",
    email: v("LEGAL_EMAIL"),
    phone: v("LEGAL_PHONE"),
  };
  return { ...info, complete: Boolean(info.name && info.street && info.city && info.email) };
}
