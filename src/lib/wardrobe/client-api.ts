import type { ImportResult, StagedPreview } from "./import-service";
import { compressImage } from "@/lib/images/client-compress";

export type ApiError = { error: string; code?: string; suggestScreenshot?: boolean; suggestBookmarklet?: boolean };

async function json<T>(res: Response): Promise<T> {
  const body = (await res.json().catch(() => ({ error: "Unerwartete Antwort vom Server." }))) as T | ApiError;
  if (!res.ok) throw Object.assign(new Error((body as ApiError).error ?? "Fehler"), body as ApiError);
  return body as T;
}

export async function importImage(file: File, analyze = true): Promise<ImportResult | { staged: StagedPreview[] }> {
  const blob = await compressImage(file);
  const fd = new FormData();
  fd.append("file", blob, file.name.replace(/\.[a-z0-9]+$/i, "") + (blob.type === "image/png" ? ".png" : ".jpg"));
  fd.append("analyze", analyze ? "1" : "0");
  return json(await fetch("/api/import/image", { method: "POST", body: fd }));
}

export async function importUrl(url: string, purpose: "wardrobe" | "shopping" = "wardrobe"): Promise<ImportResult> {
  return json(await fetch("/api/import/url", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url, purpose }) }));
}

export function discardStaging(ids: string[]) {
  for (const id of ids) {
    void fetch(`/api/import/staging/${id}`, { method: "DELETE", keepalive: true }).catch(() => undefined);
  }
}

/** Vom Lesezeichen übergebene Seite importieren. */
export async function importPage(page: { url: string; html: string; images: string[]; purpose?: "wardrobe" | "shopping" }): Promise<ImportResult> {
  return json(await fetch("/api/import/page", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(page) }));
}
