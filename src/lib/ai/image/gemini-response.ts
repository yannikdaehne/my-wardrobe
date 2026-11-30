/**
 * Auswertung von Gemini-Antworten (Bilderzeugung). Bewusst tolerant: Google hat das
 * Antwortformat mehrfach geändert (generateContent → Interactions API). Gesucht wird
 * ein Bildblock mit Base64-Daten, egal an welcher Stelle der Antwort.
 */

export type ExtractedImage = { data: string; mimeType: string };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const BASE64 = /^[A-Za-z0-9+/=\r\n]+$/;

function looksLikeImage(data: unknown, mime: unknown): data is string {
  return typeof data === "string" && data.length >= 100 && BASE64.test(data.slice(0, 200)) && (mime === undefined || (typeof mime === "string" && mime.startsWith("image/")));
}

/**
 * Erkennt einen Bildblock:
 * - generateContent: { inlineData: { mimeType, data } } bzw. { inline_data: { mime_type, data } }
 * - Interactions API: { type: "image", mime_type, data } oder { output_image: { mime_type, data } }
 */
function asImage(node: Record<string, unknown>): ExtractedImage | null {
  const inline = isObj(node.inlineData) ? node.inlineData : isObj(node.inline_data) ? node.inline_data : null;
  if (inline) {
    const mime = inline.mimeType ?? inline.mime_type;
    if (looksLikeImage(inline.data, mime)) return { data: inline.data.replace(/\s+/g, ""), mimeType: (mime as string) ?? "image/png" };
  }
  const mime = node.mimeType ?? node.mime_type;
  const typed = node.type === "image" || (typeof mime === "string" && mime.startsWith("image/"));
  if (typed && looksLikeImage(node.data, mime)) return { data: node.data.replace(/\s+/g, ""), mimeType: typeof mime === "string" ? mime : "image/png" };
  return null;
}

/** Sucht das erste erzeugte Bild in einer beliebig verschachtelten Antwort. */
export function extractGeneratedImage(json: unknown, depth = 0): ExtractedImage | null {
  if (depth > 12 || json == null) return null;
  if (Array.isArray(json)) {
    for (const v of json) {
      const hit = extractGeneratedImage(v, depth + 1);
      if (hit) return hit;
    }
    return null;
  }
  if (!isObj(json)) return null;
  const direct = asImage(json);
  if (direct) return direct;
  // Eingaben (Referenzbilder), die manche Antworten zurückspiegeln, nicht als Ergebnis werten
  for (const [k, v] of Object.entries(json)) {
    if (k === "input" || k === "contents") continue;
    const hit = extractGeneratedImage(v, depth + 1);
    if (hit) return hit;
  }
  return null;
}

/** Liefert einen lesbaren Grund, warum kein Bild kam (Sicherheitsfilter, Fehler), sofern erkennbar. */
export function describeNoImage(json: unknown): string | null {
  if (!isObj(json)) return null;
  const err = isObj(json.error) ? json.error : null;
  if (err && typeof err.message === "string") return err.message.slice(0, 300);
  const text = JSON.stringify(json);
  const reason = text.match(/"(?:finishReason|finish_reason|blockReason|block_reason)"\s*:\s*"([A-Z_]+)"/);
  if (reason && !["STOP", "FINISH_REASON_UNSPECIFIED"].includes(reason[1])) return reason[1];
  return null;
}
