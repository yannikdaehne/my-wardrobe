import { z } from "zod";
import type Anthropic from "@anthropic-ai/sdk";
import { extractUrls, normalizeProductUrl } from "@/lib/import/url";
import { checkOutfit, type Slot, sortBySlot } from "@/lib/outfits/slots";

/**
 * Werkzeuge des KI-Stylisten. Alle sind lesend – Änderungen (z. B. Outfit
 * speichern) löst ausschließlich der Nutzer per Klick aus. Eingaben werden
 * serverseitig mit Zod geprüft, bevor ein Werkzeug ausgeführt wird.
 */

const obj = (properties: Record<string, unknown>, required: string[]) => ({
  type: "object" as const,
  properties,
  required,
  additionalProperties: false,
});

export const STYLIST_TOOLS: Anthropic.Tool[] = [
  {
    name: "show_outfit",
    description:
      "Zeigt dem Nutzer ein konkretes Outfit aus seinem Kleiderschrank als Collage an (mit Speichern-Knopf). Nur Kurz-IDs aus <kleiderschrank> verwenden. Das Outfit wird geprüft; bei Fehlern kommt eine Begründung zurück.",
    strict: true,
    eager_input_streaming: true,
    input_schema: obj(
      {
        name: { type: "string", description: "Kurzer deutscher Titel, z. B. „Navy & Grau fürs Büro“" },
        item_refs: { type: "array", items: { type: "string" }, description: "Kurz-IDs der Teile, z. B. [\"i3\",\"i8\",\"i12\"]" },
        rationale: { type: "string", description: "1–2 Sätze, warum das Outfit passt" },
      },
      ["name", "item_refs", "rationale"],
    ),
  },
  {
    name: "get_item_details",
    description: "Liefert Details zu einem Kleidungsstück: Beschreibung, Notizen, Pflege, Kaufpreis und -datum, Tragehäufigkeit, Cost per Wear, Status.",
    strict: true,
    eager_input_streaming: true,
    input_schema: obj({ item_ref: { type: "string", description: "Kurz-ID, z. B. i4" } }, ["item_ref"]),
  },
  {
    name: "list_saved_outfits",
    description: "Listet die gespeicherten Outfits des Nutzers (Name, Teile als Kurz-IDs, Favorit, Bewertung, wie oft getragen).",
    strict: true,
    eager_input_streaming: true,
    input_schema: obj({}, []),
  },
  {
    name: "analyze_product_link",
    description:
      "Liest eine Produktseite, deren Link der Nutzer in diesem Gespräch selbst geschickt hat, und liefert die strukturierten Produktdaten (Name, Marke, Farbe, Material, Preis laut Seite). Andere Links werden abgelehnt.",
    strict: true,
    eager_input_streaming: true,
    input_schema: obj({ url: { type: "string" } }, ["url"]),
  },
];

export const toolInputSchemas = {
  show_outfit: z.object({ name: z.string().trim().min(1).max(120), item_refs: z.array(z.string().trim()).min(1).max(12), rationale: z.string().trim().max(800) }),
  get_item_details: z.object({ item_ref: z.string().trim().max(10) }),
  list_saved_outfits: z.object({}),
  analyze_product_link: z.object({ url: z.string().trim().max(2048) }),
} as const;
export type StylistToolName = keyof typeof toolInputSchemas;

export function isStylistTool(name: string): name is StylistToolName {
  return name in toolInputSchemas;
}

/** Prüft ein vom Stylisten vorgeschlagenes Outfit (Kurz-IDs → echte Teile, Vollständigkeit). */
export function resolveOutfit(
  itemRefs: string[],
  toId: Map<string, string>,
  slotOf: Map<string, Slot>,
): { ok: true; items: { itemId: string; slot: Slot }[] } | { ok: false; error: string } {
  const unknown = itemRefs.filter((r) => !toId.has(r));
  if (unknown.length) return { ok: false, error: `Unbekannte Kurz-IDs: ${unknown.join(", ")}. Verwende nur IDs aus <kleiderschrank>.` };
  const ids = [...new Set(itemRefs.map((r) => toId.get(r)!))];
  const items = sortBySlot(ids.map((itemId) => ({ itemId, slot: slotOf.get(itemId) ?? ("other" as Slot) })));
  const check = checkOutfit(items);
  if (!check.complete) return { ok: false, error: `Outfit ungültig: ${check.problems.join(" ")}` };
  return { ok: true, items };
}

/** Nur Links, die der Nutzer selbst im Gespräch geschickt hat, dürfen abgerufen werden (Schutz vor Prompt-Injection). */
export function isUserProvidedUrl(url: string, userTexts: string[]): boolean {
  const target = normalizeProductUrl(url);
  if (!target) return false;
  return userTexts.some((t) => extractUrls(t).some((u) => normalizeProductUrl(u) === target));
}

export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const MAX_IMAGES_PER_MESSAGE = 3;
export const MAX_IMAGE_BASE64 = 2_800_000; // ≈ 2 MB Binärdaten

export const stylistRequestSchema = z.object({
  sessionId: z.uuid().nullable().default(null),
  message: z.string().trim().min(1, { error: "Bitte eine Nachricht eingeben." }).max(4000),
  images: z
    .array(z.object({ mediaType: z.enum(ALLOWED_IMAGE_TYPES), data: z.string().max(MAX_IMAGE_BASE64).regex(/^[A-Za-z0-9+/=]+$/) }))
    .max(MAX_IMAGES_PER_MESSAGE)
    .default([]),
});
export type StylistRequest = z.input<typeof stylistRequestSchema>;

/** Ereignisse, die der Server zeilenweise (NDJSON) an die Oberfläche streamt. */
export type StylistOutfit = {
  name: string;
  rationale: string;
  items: { itemId: string; slot: Slot; name: string; imageUrl: string | null }[];
};
export type StylistEvent =
  | { t: "session"; id: string; title: string }
  | { t: "text"; d: string }
  | { t: "status"; d: string }
  | { t: "outfit"; outfit: StylistOutfit }
  | { t: "error"; m: string }
  | { t: "done" };
