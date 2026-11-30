import "server-only";
import { AiError } from "../errors";
import { describeNoImage, type ExtractedImage, extractGeneratedImage } from "./gemini-response";

/**
 * Minimaler REST-Client für die Bilderzeugung mit Google Gemini („Nano Banana“).
 * Format laut Gemini-Doku (Interactions API, Stand 2026-11). Ausschließlich serverseitig.
 */
const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/interactions";
const API_REVISION = "2026-05-20";

export type ReferenceImage = { mimeType: "image/jpeg" | "image/png" | "image/webp"; data: string };

export async function generateImageWithGemini(opts: {
  apiKey: string;
  model: string;
  prompt: string;
  references: ReferenceImage[];
  aspectRatio?: string;
  timeoutMs?: number;
}): Promise<{ image: ExtractedImage; requestId: string | null }> {
  const body = {
    model: opts.model,
    input: [
      { type: "text", text: opts.prompt },
      ...opts.references.map((r) => ({ type: "image", mime_type: r.mimeType, data: r.data })),
    ],
    response_format: { type: "image", aspect_ratio: opts.aspectRatio ?? "3:4", image_size: "1K", mime_type: "image/jpeg" },
  };

  let res: Response;
  try {
    res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": opts.apiKey, "Api-Revision": API_REVISION },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(opts.timeoutMs ?? 120_000),
      cache: "no-store",
    });
  } catch (err) {
    console.error("[gemini] Netzwerkfehler", (err as Error).message);
    throw new AiError("provider_error", "Der Bilddienst ist gerade nicht erreichbar. Bitte versuche es später erneut.");
  }

  const requestId = res.headers.get("x-request-id") ?? res.headers.get("x-goog-request-id");
  const json = (await res.json().catch(() => null)) as unknown;
  if (!res.ok) {
    const detail = describeNoImage(json) ?? `HTTP ${res.status}`;
    console.error("[gemini] API-Fehler", res.status, detail);
    if (res.status === 401 || res.status === 403) throw new AiError("not_configured", "Der Gemini-API-Schlüssel ist ungültig oder nicht freigeschaltet.");
    if (res.status === 429 && /free tier|limit: 0|upgrade your tier/i.test(detail)) {
      throw new AiError(
        "not_configured",
        "Dein Gemini-Konto ist noch im kostenlosen Tarif – darin sind Bilder gesperrt. Aktiviere in Google AI Studio die Abrechnung (Billing) für das Projekt des Schlüssels.",
      );
    }
    if (res.status === 429) throw new AiError("rate_limited", "Der Bilddienst ist ausgelastet oder dein Gemini-Kontingent ist erschöpft. Bitte später erneut versuchen.");
    if (res.status === 400 && /billing|paid|free tier|quota/i.test(detail)) {
      throw new AiError("not_configured", "Für die Bilderzeugung muss bei Google Abrechnung (Billing) aktiviert sein – es gibt dafür kein Freikontingent.");
    }
    throw new AiError("provider_error", `Der Bilddienst hat die Anfrage abgelehnt (${detail.slice(0, 160)}).`);
  }

  const image = extractGeneratedImage(json);
  if (!image) {
    const reason = describeNoImage(json);
    console.error("[gemini] kein Bild in der Antwort", reason ?? JSON.stringify(json).slice(0, 400));
    throw new AiError("refused", reason ? `Der Bilddienst hat kein Bild erzeugt (${reason}).` : "Der Bilddienst hat kein Bild erzeugt. Bitte versuche es erneut.");
  }
  return { image, requestId };
}
