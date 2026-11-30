/** Parameter, die nur der Nachverfolgung dienen und Duplikaterkennung stören. */
const TRACKING_PARAMS = [
  /^utm_/i, /^mc_/i, /^_ga$/i, /^_gl$/i, /^gclid$/i, /^gbraid$/i, /^wbraid$/i, /^fbclid$/i, /^msclkid$/i,
  /^dclid$/i, /^yclid$/i, /^srsltid$/i, /^ref$/i, /^ref_$/i, /^referrer$/i, /^source$/i, /^campaign$/i,
  /^affiliate/i, /^aff_/i, /^awc$/i, /^cjevent$/i, /^irclickid$/i, /^epik$/i, /^trk/i, /^sc_/i, /^cm_/i,
  /^emc$/i, /^ef_id$/i, /^s_kwcid$/i, /^pk_/i, /^mtm_/i,
];

/**
 * Normalisiert Produkt-URLs für die Duplikaterkennung: Kleinschreibung des Hosts,
 * ohne „www.“, ohne Fragment, ohne Tracking-Parameter, sortierte Parameter,
 * ohne abschließenden Schrägstrich. Gibt null bei ungültigen URLs zurück.
 */
export function normalizeProductUrl(input: string | null | undefined): string | null {
  if (!input) return null;
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  const params = [...url.searchParams.entries()]
    .filter(([k]) => !TRACKING_PARAMS.some((re) => re.test(k)))
    .sort(([a], [b]) => a.localeCompare(b));
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  let path = url.pathname.replace(/\/+$/, "");
  if (!path) path = "";
  const query = params.length ? `?${new URLSearchParams(params).toString()}` : "";
  return `https://${host}${path}${query}`;
}

/** Extrahiert alle http(s)-Links aus Freitext (für Mehrfachimport). */
export function extractUrls(text: string, max = 25): string[] {
  const found = text.match(/https?:\/\/[^\s<>"'`]+/gi) ?? [];
  const cleaned = found.map((u) => u.replace(/[),.;!?]+$/, ""));
  return [...new Set(cleaned)].slice(0, max);
}

export function hostLabel(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}
