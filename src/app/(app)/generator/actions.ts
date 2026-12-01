"use server";

import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { SLOT_KEYS } from "@/lib/outfits/slots";
import { AiError } from "@/lib/ai/errors";
import { generateOutfits, type GeneratorRequest, generatorRequestSchema, type GeneratorResult } from "@/lib/ai/outfit-generator";

export type GenerateActionResult = { ok: true; data: GeneratorResult } | { ok: false; error: string };

/** Erzeugt Outfit-Vorschläge ausschließlich aus dem eigenen Kleiderschrank (validiert, nichts wird automatisch gespeichert). */
export async function generateOutfitsAction(input: GeneratorRequest): Promise<GenerateActionResult> {
  await requireUser();
  const parsed = generatorRequestSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Ungültige Anfrage." };
  if (parsed.data.fixedItemIds.some((id) => parsed.data.excludedItemIds.includes(id))) {
    return { ok: false, error: "Ein Teil kann nicht gleichzeitig fixiert und ausgeschlossen sein." };
  }
  try {
    return { ok: true, data: await generateOutfits(parsed.data) };
  } catch (err) {
    if (err instanceof AiError) {
      if (err.code === "invalid_output") {
        return { ok: false, error: "Die KI konnte mit deinen Teilen keine gültigen Outfits bilden. Versuche es erneut oder lockere die Kriterien." };
      }
      return { ok: false, error: err.message };
    }
    console.error("[generator]", err);
    return { ok: false, error: "Die Outfits konnten nicht erzeugt werden." };
  }
}

// ---------------------------------------------------------------------------
// Model-Bilder für (noch nicht gespeicherte) Vorschläge – Google Gemini, kostenpflichtig
// ---------------------------------------------------------------------------

const suggestionSchema = z.object({
  items: z.array(z.object({ itemId: z.uuid(), slot: z.enum(SLOT_KEYS) })).min(2).max(12),
});

export async function visualizeSuggestionAction(input: z.input<typeof suggestionSchema>): Promise<{ ok: true; path: string; url: string | null } | { ok: false; error: string }> {
  await requireUser();
  const p = suggestionSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "Ungültige Anfrage." };
  const [{ visualizeSuggestion }, { getDefaultModelType }, { MODEL_TYPE_MISSING }] = await Promise.all([
    import("@/lib/ai/outfit-visualization"),
    import("@/lib/db/style"),
    import("@/lib/style/personal"),
  ]);
  // Model (Mann/Frau) aus dem Stilprofil, nie vom Client
  const modelType = await getDefaultModelType();
  if (!modelType) return { ok: false, error: MODEL_TYPE_MISSING };
  try {
    return { ok: true, ...(await visualizeSuggestion(p.data.items, modelType)) };
  } catch (err) {
    if (err instanceof AiError) return { ok: false, error: err.message };
    console.error("[generator/visualize]", err);
    return { ok: false, error: "Das Model-Bild konnte nicht erzeugt werden." };
  }
}

/** Vorläufige Model-Bilder verwerfen (z. B. beim Neu-Generieren oder Verlassen der Seite). */
export async function discardSuggestionImages(paths: string[]): Promise<void> {
  const user = await requireUser();
  const p = z.array(z.string().max(300)).max(20).safeParse(paths);
  if (!p.success) return;
  const { discardGenerated } = await import("@/lib/ai/outfit-visualization");
  await discardGenerated(user.id, p.data);
}
