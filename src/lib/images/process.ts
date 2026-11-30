import "server-only";
import sharp, { type Metadata } from "sharp";

/**
 * Serverseitige Bildverarbeitung:
 * - prüft den tatsächlichen Dateityp anhand des Inhalts (nicht des Dateinamens)
 * - korrigiert die Ausrichtung (EXIF) und entfernt ALLE Metadaten (z. B. GPS)
 * - erzeugt Original (max. 2400 px), Anzeige (1200 px) und Vorschaubild (480 px) als WebP/JPEG
 * - berechnet einen Wahrnehmungs-Hash (dHash) für die Duplikaterkennung
 */

export const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;
const ALLOWED_FORMATS = new Set(["jpeg", "png", "webp", "avif", "heif", "gif"]);
const MAX_PIXELS = 60_000_000;

export class ImageProcessingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImageProcessingError";
  }
}

export type ProcessedImage = {
  original: { data: Buffer; mime: "image/jpeg" | "image/png"; width: number; height: number };
  display: { data: Buffer; mime: "image/webp"; width: number; height: number };
  thumbnail: { data: Buffer; mime: "image/webp"; width: number; height: number };
  perceptualHash: string;
  hasAlpha: boolean;
};

export async function processImage(input: Buffer): Promise<ProcessedImage> {
  try {
    return await processImageUnsafe(input);
  } catch (err) {
    if (err instanceof ImageProcessingError) throw err;
    // Dekodierfehler (z. B. HEIC mit HEVC-Kompression, für die sharp keinen Decoder mitbringt)
    // als verständliche Meldung statt Serverfehler zurückgeben.
    const msg = err instanceof Error ? err.message : "";
    if (/heif|hevc|heic/i.test(msg)) {
      throw new ImageProcessingError("HEIC-Fotos kann der Server nicht lesen. Bitte als JPEG exportieren oder das Foto in Safari hochladen (dort wird es automatisch umgewandelt).");
    }
    throw new ImageProcessingError("Das Bild konnte nicht verarbeitet werden. Bitte versuche es mit einer JPEG- oder PNG-Datei.");
  }
}

async function processImageUnsafe(input: Buffer): Promise<ProcessedImage> {
  if (input.length === 0 || input.length > MAX_UPLOAD_BYTES) {
    throw new ImageProcessingError("Das Bild ist leer oder größer als 12 MB.");
  }
  let meta: Metadata;
  try {
    meta = await sharp(input, { limitInputPixels: MAX_PIXELS }).metadata();
  } catch {
    throw new ImageProcessingError("Die Datei ist kein lesbares Bild.");
  }
  if (!meta.format || !ALLOWED_FORMATS.has(meta.format)) {
    throw new ImageProcessingError("Dieses Bildformat wird nicht unterstützt (erlaubt: JPEG, PNG, WebP, AVIF, HEIC).");
  }

  // .rotate() ohne Argument wendet die EXIF-Ausrichtung an; Metadaten werden standardmäßig nicht übernommen.
  const base = () => sharp(input, { limitInputPixels: MAX_PIXELS, animated: false }).rotate();
  const hasAlpha = Boolean(meta.hasAlpha);

  const originalPipeline = base().resize({ width: 2400, height: 2400, fit: "inside", withoutEnlargement: true });
  const original = hasAlpha
    ? await originalPipeline.png({ compressionLevel: 9, palette: false }).toBuffer({ resolveWithObject: true })
    : await originalPipeline.jpeg({ quality: 88, mozjpeg: true }).toBuffer({ resolveWithObject: true });

  const display = await base()
    .resize({ width: 1200, height: 1500, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82, alphaQuality: 90 })
    .toBuffer({ resolveWithObject: true });
  const thumbnail = await base()
    .resize({ width: 480, height: 600, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 76 })
    .toBuffer({ resolveWithObject: true });

  return {
    original: {
      data: original.data,
      mime: hasAlpha ? "image/png" : "image/jpeg",
      width: original.info.width,
      height: original.info.height,
    },
    display: { data: display.data, mime: "image/webp", width: display.info.width, height: display.info.height },
    thumbnail: { data: thumbnail.data, mime: "image/webp", width: thumbnail.info.width, height: thumbnail.info.height },
    perceptualHash: await differenceHash(input),
    hasAlpha,
  };
}

/** 64-Bit-dHash als 16-stelliger Hex-String. Transparente Flächen werden weiß hinterlegt. */
export async function differenceHash(input: Buffer): Promise<string> {
  const { data } = await sharp(input, { limitInputPixels: MAX_PIXELS })
    .rotate()
    .flatten({ background: "#ffffff" })
    .greyscale()
    .resize(9, 8, { fit: "fill" })
    .raw()
    .toBuffer({ resolveWithObject: true });
  let bits = "";
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      bits += data[y * 9 + x] > data[y * 9 + x + 1] ? "1" : "0";
    }
  }
  return BigInt(`0b${bits}`).toString(16).padStart(16, "0");
}

/** Skaliertes JPEG für die KI-Bildanalyse (spart Tokens). */
export async function imageForAnalysis(input: Buffer): Promise<{ data: string; mime: "image/jpeg" }> {
  const buf = await sharp(input, { limitInputPixels: MAX_PIXELS })
    .rotate()
    .flatten({ background: "#ffffff" })
    .resize({ width: 896, height: 896, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 80 })
    .toBuffer();
  return { data: buf.toString("base64"), mime: "image/jpeg" };
}
