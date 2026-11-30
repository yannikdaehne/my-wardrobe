import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { differenceHash, ImageProcessingError, processImage } = await import("./process");
const { hammingDistance } = await import("./hash");

async function photo(width = 3000, height = 2000, withExif = true) {
  const img = sharp({ create: { width, height, channels: 3, background: { r: 30, g: 40, b: 80 } } })
    .composite([{ input: Buffer.from(`<svg width="${width}" height="${height}"><rect x="200" y="200" width="${width / 2}" height="${height / 3}" fill="#d6c4a6"/></svg>`) }]);
  return withExif
    ? img.jpeg().withExif({ IFD0: { Make: "TestCam", Copyright: "GPS-Test" } }).toBuffer()
    : img.jpeg().toBuffer();
}

describe("processImage", () => {
  it("verkleinert, erzeugt Varianten und entfernt Metadaten", async () => {
    const input = await photo();
    expect((await sharp(input).metadata()).exif).toBeDefined();
    const out = await processImage(input);
    expect(Math.max(out.original.width, out.original.height)).toBe(2400);
    expect(out.display.width).toBeLessThanOrEqual(1200);
    expect(out.thumbnail.width).toBeLessThanOrEqual(480);
    expect(out.original.mime).toBe("image/jpeg");
    expect(out.display.mime).toBe("image/webp");
    expect((await sharp(out.original.data).metadata()).exif).toBeUndefined();
    expect(out.perceptualHash).toMatch(/^[0-9a-f]{16}$/);
  });

  it("behält Transparenz bei (freigestellte Bilder)", async () => {
    const png = await sharp({ create: { width: 400, height: 500, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
    const out = await processImage(png);
    expect(out.hasAlpha).toBe(true);
    expect(out.original.mime).toBe("image/png");
  });

  it("lehnt Nicht-Bilder ab", async () => {
    await expect(processImage(Buffer.from("<html>kein Bild</html>"))).rejects.toBeInstanceOf(ImageProcessingError);
    await expect(processImage(Buffer.alloc(0))).rejects.toBeInstanceOf(ImageProcessingError);
  });

  it("meldet nicht dekodierbare Bilder verständlich statt mit Serverfehler", async () => {
    // Kopfdaten lesbar, Bilddaten kaputt – dieselbe Fehlerart wie HEIC-Fotos ohne HEVC-Decoder
    const truncated = (await photo(800, 600, false)).subarray(0, 600);
    await expect(processImage(truncated)).rejects.toBeInstanceOf(ImageProcessingError);
  });

  it("liefert ähnliche Hashes für skalierte Versionen desselben Bildes", async () => {
    const a = await photo(3000, 2000, false);
    const b = await sharp(a).resize(600).jpeg({ quality: 60 }).toBuffer();
    expect(hammingDistance(await differenceHash(a), await differenceHash(b))).toBeLessThanOrEqual(5);
  });
});
