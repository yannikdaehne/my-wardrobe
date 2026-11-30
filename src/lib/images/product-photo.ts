/**
 * Auswahl eines einheitlichen Produktfotos (Teil einzeln, ohne Person, auf weißem
 * Hintergrund) aus mehreren Bildern. Reine Logik, unit-getestet.
 */

/** Ab diesem Anteil (fast) weißer Randpixel gilt der Hintergrund als weiß. */
export const WHITE_BORDER_THRESHOLD = 0.9;
/** Ein Pixel gilt als weiß, wenn alle Kanäle mindestens diesen Wert haben. */
export const WHITE_LEVEL = 242;

export type PhotoCandidate = {
  index: number;
  /** Anteil weißer Pixel am Bildrand (0–1), per Pixeltest */
  whiteBorder: number;
  /** Laut Bildanalyse: Person/Körperteile zu sehen? null = unbekannt */
  person: boolean | null;
  /** Laut Bildanalyse: genau ein Kleidungsstück, freigestellt? null = unbekannt */
  singleGarment: boolean | null;
  /** Laut Bildanalyse: Ist das Teil vollständig zu sehen (keine Detail-/Ausschnittaufnahme)? null = unbekannt */
  fullGarment?: boolean | null;
};

/** Anteil weißer Pixel in einem Randstreifen eines RGB(A)-Rasters. */
export function whiteBorderRatio(data: Uint8Array | Buffer, width: number, height: number, channels: number, border = 2): number {
  let white = 0;
  let total = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (x >= border && x < width - border && y >= border && y < height - border) continue;
      const i = (y * width + x) * channels;
      const alpha = channels === 4 ? data[i + 3] : 255;
      const isWhite = alpha < 16 || (data[i] >= WHITE_LEVEL && data[i + 1] >= WHITE_LEVEL && data[i + 2] >= WHITE_LEVEL);
      if (isWhite) white++;
      total++;
    }
  }
  return total ? white / total : 0;
}

/** Ist das Bild bereits ein passendes Produktfoto? Ohne Bildanalyse wird nicht geraten (Person unbekannt → nein). */
export function isCleanProductPhoto(c: PhotoCandidate): boolean {
  return c.whiteBorder >= WHITE_BORDER_THRESHOLD && c.person === false && c.singleGarment !== false && c.fullGarment !== false;
}

/**
 * Wählt das beste vorhandene Produktfoto (höchster Weißanteil) oder null.
 * Außerdem die beste Vorlage für eine KI-Erzeugung: bevorzugt Bilder ohne Person.
 */
export function chooseProductPhoto(cands: PhotoCandidate[]): { ready: number | null; source: number | null } {
  if (!cands.length) return { ready: null, source: null };
  const ready = [...cands].filter(isCleanProductPhoto).sort((a, b) => b.whiteBorder - a.whiteBorder)[0];
  // Vorlage: Teil vollständig sichtbar vor allem anderen (Detailaufnahmen taugen nicht), dann ohne Person, dann freigestellt
  const source = [...cands].sort(
    (a, b) =>
      Number(b.fullGarment === true) - Number(a.fullGarment === true) ||
      Number(a.person === true) - Number(b.person === true) ||
      Number(b.singleGarment === true) - Number(a.singleGarment === true) ||
      a.index - b.index,
  )[0];
  return { ready: ready?.index ?? null, source: source?.index ?? null };
}
