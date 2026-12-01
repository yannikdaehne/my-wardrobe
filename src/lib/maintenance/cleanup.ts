/**
 * Auswahl veralteter Zwischendateien (reine Logik, unit-getestet).
 * Betroffen sind nur zwei Bereiche, die nie dauerhaft gebraucht werden:
 *   <user>/staging/<id>/…      Import-Bilder, die nie gespeichert wurden
 *   <user>/generated/…         vorläufige Model-Bilder aus dem Generator
 *   <user>/shopping/…          Model-Bilder von „Outfit zu einem Teil“ (gehören zu 7 Tage gespeicherten Ergebnissen)
 * Alles andere (Teile, Wunschliste, Outfit-Bilder) wird nie angefasst.
 */

export const MAX_AGE_HOURS = 24;

const USER_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const STAGING_FILE_RE = /^([0-9a-f-]{36})\/staging\/[0-9a-f-]{36}-[0-9a-f]{16}\/(original|display|thumbnail)-\d{1,5}x\d{1,5}\.(jpg|png|webp)$/;
const GENERATED_FILE_RE = /^([0-9a-f-]{36})\/generated\/model-[0-9a-f-]{36}\.jpg$/;

const SHOPPING_FILE_RE = /^([0-9a-f-]{36})\/shopping\/(outfit|thumb)-[0-9a-f-]{36}\.jpg$/;
/** Shopping-Bilder leben etwas länger als ihr gespeichertes Ergebnis (7 Tage). */
export const SHOPPING_MAX_AGE_HOURS = 8 * 24;

export function isUserFolder(name: string): boolean {
  return USER_RE.test(name);
}

/** Darf diese Datei gelöscht werden? Nur bekannte Zwischenpfade und nur, wenn älter als `maxAgeHours`. */
export function isExpiredTemp(path: string, createdAt: string | null | undefined, now: Date, maxAgeHours = MAX_AGE_HOURS): boolean {
  const shopping = SHOPPING_FILE_RE.test(path);
  if (!STAGING_FILE_RE.test(path) && !GENERATED_FILE_RE.test(path) && !shopping) return false;
  if (shopping) maxAgeHours = Math.max(maxAgeHours, SHOPPING_MAX_AGE_HOURS);
  if (!createdAt) return false; // ohne Zeitstempel nichts löschen
  const t = Date.parse(createdAt);
  if (Number.isNaN(t)) return false;
  return now.getTime() - t > maxAgeHours * 3_600_000;
}
