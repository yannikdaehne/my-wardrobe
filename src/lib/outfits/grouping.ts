/** Gruppierung gespeicherter Outfits nach Anlass (reine Logik, unit-getestet). */

export type OutfitGroup<T> = { key: string; label: string; items: T[] };

export const NO_OCCASION_LABEL = "Ohne Anlass";

/**
 * Ordnet jedes Outfit seinem ersten Anlass zu (Groß-/Kleinschreibung und Leerzeichen egal).
 * Gruppen mit den meisten Outfits zuerst, bei Gleichstand alphabetisch; „Ohne Anlass“ immer am Ende.
 * Innerhalb einer Gruppe bleibt die Reihenfolge der Eingabe (neueste zuerst) erhalten.
 */
export function groupByOccasion<T extends { occasions?: string[] }>(outfits: T[]): OutfitGroup<T>[] {
  const groups = new Map<string, OutfitGroup<T>>();
  const none: OutfitGroup<T> = { key: "", label: NO_OCCASION_LABEL, items: [] };
  for (const outfit of outfits) {
    const raw = (outfit.occasions ?? []).map((o) => o.trim().replace(/\s+/g, " ")).find(Boolean);
    if (!raw) {
      none.items.push(outfit);
      continue;
    }
    const key = raw.toLocaleLowerCase("de-DE");
    const group = groups.get(key) ?? { key, label: raw.charAt(0).toLocaleUpperCase("de-DE") + raw.slice(1), items: [] };
    group.items.push(outfit);
    groups.set(key, group);
  }
  const sorted = [...groups.values()].sort((a, b) => b.items.length - a.items.length || a.label.localeCompare(b.label, "de"));
  return none.items.length ? [...sorted, none] : sorted;
}
