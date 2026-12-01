import type { StockStatus } from "./stock";

/**
 * Welche Shops lassen sich automatisch prüfen? (reine Logik, unit-getestet)
 * Nach jeder Prüfung von Produktseiten zählt die App je Shop, ob die Seite auswertbar war
 * oder blockiert/ohne Daten blieb. Daraus entstehen Hinweise für die Websuche:
 * prüfbare Shops bevorzugen, nicht prüfbare meiden.
 */

export type HostStats = Record<string, { ok: number; blocked: number; at: string }>;

/**
 * Startwerte aus eigenen Live-Tests (Stand 2026-12): auswertbar bzw. blockiert/ohne Daten.
 * Werden durch echte Prüfungen des Nutzers überstimmt.
 */
const SEED_OK = ["lyst.com", "tweedshop.de", "frankonia.de", "shoepassion.de", "dunhill.com", "bergzeit.de", "zalando.de", "breuninger.com", "tom-tailor.de", "gant.com"];
const SEED_BLOCKED = ["asos.com", "daniels-shop.de", "hockerty.de", "clarks.com", "otto.de", "aboutyou.de", "walbusch.de"];

/**
 * Trend-Schlagwörter, nach denen sich Shops und Angebote gern benennen („Old Money Loafer“) – meist kleine,
 * schwer einschätzbare Shops statt bekannter Marken/Händler. Shops mit so einem Namen werden verworfen,
 * Angebote mit dem Schlagwort im Produktnamen nach hinten sortiert.
 */
const TREND_WORDS = ["oldmoney", "quietluxury", "darkacademia", "coastalgrandma", "cleangirl", "stealthwealth"];
const squash = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");

/** Shop ist nach einem Trend-Schlagwort benannt (z. B. wearoldmoney.com). */
export function isTrendShop(url: string): boolean {
  const host = hostOf(url);
  return !!host && TREND_WORDS.some((w) => squash(host).includes(w));
}

/** Produktname enthält ein Trend-Schlagwort (z. B. „Old Money Klassische Loafers“). */
export function hasTrendName(name: string): boolean {
  return TREND_WORDS.some((w) => squash(name).includes(w));
}

export const hostOf = (url: string): string | null => {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
};

/** Prüfergebnis → zählt als „auswertbar“, „nicht prüfbar“ oder gar nicht (Seite weg, keine Produktseite). */
function outcome(status: StockStatus): "ok" | "blocked" | null {
  if (status === "unknown") return "blocked";
  if (status === "gone" || status === "not_product") return null;
  return "ok";
}

/** Neue Prüfergebnisse einrechnen (höchstens 300 Shops, die zuletzt gesehenen bleiben). */
export function addChecks(stats: HostStats, checks: { url: string; status: StockStatus }[], now = new Date()): HostStats {
  const next: HostStats = { ...stats };
  for (const c of checks) {
    const host = hostOf(c.url);
    const o = outcome(c.status);
    if (!host || !o) continue;
    const cur = next[host] ?? { ok: 0, blocked: 0, at: now.toISOString() };
    next[host] = { ok: cur.ok + (o === "ok" ? 1 : 0), blocked: cur.blocked + (o === "blocked" ? 1 : 0), at: now.toISOString() };
  }
  const entries = Object.entries(next).sort((a, b) => b[1].at.localeCompare(a[1].at)).slice(0, 300);
  return Object.fromEntries(entries);
}

/** Hinweise für die Suche: bevorzugen (prüfbar) und meiden (nicht prüfbar), je höchstens `max`. */
export function hostHints(stats: HostStats, max = 15): { prefer: string[]; avoid: string[] } {
  const merged: HostStats = {};
  for (const h of SEED_OK) merged[h] = { ok: 1, blocked: 0, at: "" };
  for (const h of SEED_BLOCKED) merged[h] = { ok: 0, blocked: 1, at: "" };
  for (const [h, s] of Object.entries(stats)) merged[h] = s; // eigene Prüfungen haben Vorrang
  const rows = Object.entries(merged);
  const prefer = rows
    .filter(([, s]) => s.ok > 0 && s.ok >= s.blocked)
    .sort((a, b) => b[1].ok - a[1].ok)
    .map(([h]) => h);
  const avoid = rows
    .filter(([, s]) => s.blocked > 0 && s.blocked > s.ok)
    .sort((a, b) => b[1].blocked - a[1].blocked)
    .map(([h]) => h);
  return { prefer: prefer.slice(0, max), avoid: avoid.slice(0, max) };
}

/** Prompt-Abschnitt für die Websuche (leer, wenn nichts bekannt ist). */
export function shopHintBlock(h: { prefer: string[]; avoid: string[] }): string {
  const lines = [
    h.prefer.length ? `Bevorzugen – Lieferbarkeit und Größe lassen sich dort prüfen: ${h.prefer.join(", ")}` : null,
    h.avoid.length ? `Meiden – dort ist keine Prüfung möglich, Treffer landen ganz hinten: ${h.avoid.join(", ")}` : null,
  ].filter(Boolean);
  return lines.length ? `<shops>\n${lines.join("\n")}\nAndere große Shops und Markenshops sind ebenfalls erlaubt.\n</shops>` : "";
}
