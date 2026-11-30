export type ImageRow = {
  id: string;
  storage_path: string;
  kind: string;
  is_primary: boolean;
  derived_from: string | null;
  sort_order: number;
};

/** Liefert den Pfad der gewünschten Variante des Hauptbilds (mit sinnvollen Rückfällen). */
export function pickImagePath(images: ImageRow[] | null | undefined, variant: "thumbnail" | "display" | "original" = "thumbnail"): string | null {
  if (!images?.length) return null;
  const roots = images.filter((i) => !i.derived_from).sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order);
  const root = roots[0];
  if (!root) return images[0].storage_path;
  if (variant === "original") return root.storage_path;
  const derived = images.filter((i) => i.derived_from === root.id);
  // Freigestellte Version bevorzugen, wenn vorhanden und Hauptbild
  const order = variant === "thumbnail" ? ["thumbnail", "display", "no_background"] : ["display", "no_background", "thumbnail"];
  for (const kind of order) {
    const hit = derived.find((d) => d.kind === kind);
    if (hit) return hit.storage_path;
  }
  return root.storage_path;
}

export const IMAGE_COLUMNS = "id, storage_path, kind, is_primary, derived_from, sort_order";

/**
 * Pfad des KI-Model-Bilds eines Outfits – nur, wenn es noch zu den aktuellen Teilen passt
 * (sonst würde ein veraltetes Bild andere Kleidung zeigen).
 */
export function currentModelImagePath(aiMetadata: unknown, itemIds: string[]): string | null {
  const vis = (aiMetadata as { visualization?: { path?: unknown; itemIds?: unknown } } | null)?.visualization;
  if (!vis || typeof vis.path !== "string" || !Array.isArray(vis.itemIds)) return null;
  const a = [...vis.itemIds].map(String).sort().join(",");
  const b = [...itemIds].sort().join(",");
  return a === b ? vis.path : null;
}
