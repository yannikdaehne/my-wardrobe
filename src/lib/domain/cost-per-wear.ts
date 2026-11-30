/**
 * Cost per Wear = Kaufpreis / Anzahl tatsächlicher Nutzungen.
 *
 * Unbekannte Kaufpreise (null) oder fehlende Nutzungen (0) ergeben bewusst
 * `null` – niemals 0 oder Unendlich. So wird nichts vorgetäuscht.
 */
export function costPerWear(
  purchasePrice: number | null | undefined,
  wearCount: number | null | undefined,
): number | null {
  if (purchasePrice == null || !Number.isFinite(purchasePrice) || purchasePrice < 0) return null;
  if (wearCount == null || !Number.isInteger(wearCount) || wearCount <= 0) return null;
  return Math.round((purchasePrice / wearCount) * 100) / 100;
}

/** Summiert nur bekannte Preise und gibt an, wie viele unbekannt waren. */
export function sumKnownPrices(prices: Array<number | null | undefined>) {
  let total = 0;
  let known = 0;
  let unknown = 0;
  for (const p of prices) {
    if (p == null || !Number.isFinite(p)) unknown++;
    else {
      total += p;
      known++;
    }
  }
  return { total: Math.round(total * 100) / 100, known, unknown };
}
