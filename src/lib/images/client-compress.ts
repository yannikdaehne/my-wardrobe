/**
 * Komprimiert Fotos im Browser vor dem Upload (spart Datenvolumen unterwegs und
 * bleibt unter den Upload-Grenzen). Ausrichtung wird übernommen, max. 2400 px.
 * PNGs mit Transparenz (z. B. freigestellte Bilder) bleiben PNG.
 *
 * Formate, die der Server nicht sicher verarbeiten kann (v. a. HEIC/HEIF von iPhone-Fotos),
 * werden IMMER in JPEG umgewandelt – auch wenn das JPEG größer ist als das Original.
 */

/** Formate, die der Server direkt verarbeitet. */
const SERVER_SAFE = /^image\/(jpeg|png|webp)$/;

export function isHeic(file: File): boolean {
  return /^image\/hei[cf]/.test(file.type) || /\.(heic|heif)$/i.test(file.name);
}

async function decode(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void } | null> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
  } catch {
    // Rückfall: Manche Browser (z. B. Safari bei HEIC) dekodieren nur über <img>
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.decoding = "async";
      img.src = url;
      await img.decode();
      if (!img.naturalWidth) return null;
      return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => URL.revokeObjectURL(url) };
    } catch {
      URL.revokeObjectURL(url);
      return null;
    }
  }
}

export class UnsupportedImageError extends Error {
  constructor() {
    super(
      "Dieses Foto (HEIC) kann dein Browser nicht umwandeln. Öffne es in „Fotos“/„Vorschau“ und exportiere es als JPEG, oder nutze Safari.",
    );
    this.name = "UnsupportedImageError";
  }
}

export async function compressImage(file: File, maxSize = 2400, quality = 0.88): Promise<Blob> {
  if (!file.type.startsWith("image/") && !isHeic(file)) throw new Error("Keine Bilddatei.");
  const mustConvert = isHeic(file) || !SERVER_SAFE.test(file.type);
  // Kleine JPEG/WebP-Dateien unverändert übernehmen
  if (!mustConvert && file.size < 1_200_000 && /image\/(jpeg|webp)/.test(file.type)) return file;

  const decoded = await decode(file);
  if (!decoded) {
    if (mustConvert && isHeic(file)) throw new UnsupportedImageError();
    return file; // Server prüft und verarbeitet das Original
  }
  const scale = Math.min(1, maxSize / Math.max(decoded.width, decoded.height));
  const w = Math.round(decoded.width * scale);
  const h = Math.round(decoded.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    decoded.close();
    if (mustConvert && isHeic(file)) throw new UnsupportedImageError();
    return file;
  }
  ctx.drawImage(decoded.source, 0, 0, w, h);
  decoded.close();
  const keepPng = file.type === "image/png" && file.size < 6_000_000;
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, keepPng ? "image/png" : "image/jpeg", quality));
  if (!blob) {
    if (mustConvert && isHeic(file)) throw new UnsupportedImageError();
    return file;
  }
  // Umwandlung erzwingen, wenn das Original nicht serversicher ist; sonst die kleinere Datei nehmen
  return mustConvert || blob.size < file.size ? blob : file;
}
