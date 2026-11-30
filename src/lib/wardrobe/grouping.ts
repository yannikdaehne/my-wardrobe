/** Gruppierung der Kleiderschrank-Liste nach Kategorie (reine Logik, unit-getestet). */

export type GroupableItem = { id: string; category_id: string | null };
export type ItemGroup<T> = { key: string; label: string | null; items: T[] };

/**
 * Teilt die (bereits nach Kategorie sortierte) Liste in aufeinanderfolgende Gruppen je Kategorie.
 * Ohne Kategorien-Liste bleibt alles eine Gruppe ohne Überschrift.
 */
export function groupItems<T extends GroupableItem>(items: T[], categories: { id: string; name: string }[] | null): ItemGroup<T>[] {
  if (!categories) return [{ key: "all", label: null, items }];
  const names = new Map(categories.map((c) => [c.id, c.name]));
  const groups: ItemGroup<T>[] = [];
  for (const item of items) {
    const key = item.category_id ?? "none";
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(item);
    else groups.push({ key, label: item.category_id ? (names.get(item.category_id) ?? "Weitere Kategorie") : "Ohne Kategorie", items: [item] });
  }
  return groups;
}
