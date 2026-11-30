import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { chooseProductPhoto, isCleanProductPhoto, type PhotoCandidate, whiteBorderRatio } from "./product-photo";

async function raw(bg: { r: number; g: number; b: number }, withBox = true) {
  const img = sharp({ create: { width: 96, height: 120, channels: 3, background: bg } });
  const composed = withBox
    ? img.composite([{ input: Buffer.from(`<svg width="96" height="120"><rect x="20" y="20" width="56" height="80" fill="#333"/></svg>`) }])
    : img;
  const { data, info } = await composed.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return whiteBorderRatio(data, info.width, info.height, info.channels);
}

const c = (p: Partial<PhotoCandidate> & { index: number }): PhotoCandidate => ({ whiteBorder: 0, person: null, singleGarment: null, ...p });

describe("Produktfoto auf Weiß erkennen", () => {
  it("misst den Weißanteil am Bildrand", async () => {
    expect(await raw({ r: 255, g: 255, b: 255 })).toBe(1);
    expect(await raw({ r: 238, g: 236, b: 232 })).toBe(0); // hellgrauer Studiohintergrund ist kein Weiß
  });

  it("verlangt Weiß, keine Person und ein einzelnes Teil", () => {
    expect(isCleanProductPhoto(c({ index: 0, whiteBorder: 0.97, person: false, singleGarment: true }))).toBe(true);
    expect(isCleanProductPhoto(c({ index: 0, whiteBorder: 0.97, person: true, singleGarment: true }))).toBe(false);
    expect(isCleanProductPhoto(c({ index: 0, whiteBorder: 0.5, person: false, singleGarment: true }))).toBe(false);
    // Ohne Bildanalyse (Person unbekannt) wird nicht geraten
    expect(isCleanProductPhoto(c({ index: 0, whiteBorder: 1 }))).toBe(false);
  });

  it("wählt das vorhandene Produktfoto oder die beste Vorlage ohne Person", () => {
    const cands = [
      c({ index: 0, whiteBorder: 0.2, person: true, singleGarment: true }),
      c({ index: 1, whiteBorder: 0.95, person: false, singleGarment: true }),
      c({ index: 2, whiteBorder: 0.99, person: false, singleGarment: false }),
    ];
    expect(chooseProductPhoto(cands)).toEqual({ ready: 1, source: 1 });
    // Nur Model-Foto (vollständig) und Detailaufnahme ohne Person → Model-Foto ist die bessere Vorlage
    const onlyModels = [
      c({ index: 0, whiteBorder: 0.1, person: false, singleGarment: false, fullGarment: false }),
      c({ index: 1, whiteBorder: 0.1, person: true, singleGarment: false, fullGarment: true }),
    ];
    expect(chooseProductPhoto(onlyModels)).toEqual({ ready: null, source: 1 });
    expect(isCleanProductPhoto(c({ index: 0, whiteBorder: 1, person: false, singleGarment: true, fullGarment: false }))).toBe(false);
    expect(chooseProductPhoto([])).toEqual({ ready: null, source: null });
  });
});
