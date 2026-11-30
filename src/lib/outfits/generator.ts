import { z } from "zod";
import { type CatalogItem, fitsTemperature } from "./catalog";
import { checkOutfit, type Slot, sortBySlot } from "./slots";

/** Strukturierte Antwort der KI für den Outfit-Generator (Kurz-IDs statt UUIDs). */
export const generatorOutputSchema = z.object({
  outfits: z.array(
    z.object({
      name: z.string(),
      item_refs: z.array(z.string()),
      rationale: z.string(),
      styling_tips: z.array(z.string()),
      formality: z.number().int().nullable(),
      /** Passender Anlass (kurz, Deutsch), wenn der Nutzer keinen vorgegeben hat */
      occasion: z.string().nullable(),
      /** Nur ausdrücklich optionaler Hinweis auf ein fehlendes Teil – kein konkretes Produkt. */
      optional_purchase_hint: z.string().nullable(),
    }),
  ),
  notes: z.string().nullable(),
});
export type GeneratorOutput = z.infer<typeof generatorOutputSchema>;

export type GeneratedOutfit = {
  name: string;
  items: { itemId: string; slot: Slot }[];
  rationale: string;
  stylingTips: string[];
  formality: number | null;
  /** Von der KI vorgeschlagener Anlass (null = keiner) */
  occasion: string | null;
  optionalPurchaseHint: string | null;
};

export type ValidationContext = {
  /** Kurz-ID → UUID (nur Teile, die der KI angeboten wurden) */
  toId: Map<string, string>;
  /** UUID → tatsächlicher Slot laut Kategorie (maßgeblich, nicht die KI) */
  slotOf: Map<string, Slot>;
  fixed: string[];
  excluded: string[];
};

const short = (s: string, max: number) => s.replace(/\s+/g, " ").trim().slice(0, max);

/**
 * Übersetzt und prüft die KI-Vorschläge. Ungültige Outfits werden verworfen und
 * als Problem gemeldet (für eine gezielte Neugenerierung). Gültig ist ein Outfit nur,
 * wenn alle Teile existieren, angeboten wurden, alle fixierten Teile enthält, keine
 * ausgeschlossenen, vollständig ist und sich von den übrigen Vorschlägen unterscheidet.
 */
export function validateGenerated(output: GeneratorOutput, ctx: ValidationContext): { outfits: GeneratedOutfit[]; problems: string[] } {
  const problems: string[] = [];
  const outfits: GeneratedOutfit[] = [];
  const seen = new Set<string>();
  const excluded = new Set(ctx.excluded);

  output.outfits.forEach((o, index) => {
    const label = `Outfit ${index + 1}`;
    const unknown = o.item_refs.filter((r) => !ctx.toId.has(r.trim()));
    if (unknown.length) {
      problems.push(`${label}: unbekannte Kurz-IDs ${unknown.slice(0, 5).join(", ")} – nur IDs aus dem Katalog verwenden.`);
      return;
    }
    const ids = [...new Set(o.item_refs.map((r) => ctx.toId.get(r.trim())!))];
    const entries = ids.map((itemId) => ({ itemId, slot: ctx.slotOf.get(itemId) ?? ("other" as Slot) }));

    const missingFixed = ctx.fixed.filter((f) => !ids.includes(f));
    if (missingFixed.length) {
      problems.push(`${label}: fixierte Teile fehlen.`);
      return;
    }
    if (ids.some((id) => excluded.has(id))) {
      problems.push(`${label}: enthält ausgeschlossene Teile.`);
      return;
    }
    const check = checkOutfit(entries);
    if (!check.complete) {
      problems.push(`${label}: ${check.problems.join(" ")}`);
      return;
    }
    const key = [...ids].sort().join(",");
    if (seen.has(key)) {
      problems.push(`${label}: identisch mit einem anderen Vorschlag.`);
      return;
    }
    seen.add(key);
    outfits.push({
      name: short(o.name, 80) || `Vorschlag ${outfits.length + 1}`,
      items: sortBySlot(entries),
      rationale: short(o.rationale, 800),
      stylingTips: o.styling_tips.map((t) => short(t, 200)).filter(Boolean).slice(0, 4),
      formality: o.formality != null && o.formality >= 1 && o.formality <= 5 ? o.formality : null,
      occasion: o.occasion ? short(o.occasion, 40) || null : null,
      optionalPurchaseHint: o.optional_purchase_hint ? short(o.optional_purchase_hint, 240) : null,
    });
  });
  return { outfits, problems };
}

/** Grobe Vorauswahl in der App: verfügbar, nicht ausgeschlossen, Temperatur/Formalität plausibel. Unbekanntes bleibt drin. */
export type PrefilterRequest = {
  fixedItemIds: string[];
  excludedItemIds: string[];
  avoidColors: string[];
  temperatureC: number | null;
  formality: number | null;
};

export function prefilter<T extends CatalogItem & { status: string }>(items: T[], req: PrefilterRequest): T[] {
  const fixed = new Set(req.fixedItemIds);
  const excluded = new Set(req.excludedItemIds);
  const avoid = req.avoidColors.map((c) => c.toLowerCase());
  return items.filter((it) => {
    if (fixed.has(it.id)) return true;
    if (excluded.has(it.id) || it.status !== "available") return false;
    if (!fitsTemperature(it, req.temperatureC)) return false;
    if (req.formality != null && it.formality != null && Math.abs(it.formality - req.formality) > 2) return false;
    if (it.primary_color && avoid.includes(it.primary_color.toLowerCase())) return false;
    return true;
  });
}

/** Ohne Oberteil, Hose bzw. Einteiler oder Schuhe kann kein vollständiges Outfit entstehen – dann keine kostenpflichtige Anfrage. */
export function missingEssentials(items: { slot: Slot }[]): string | null {
  const has = (...s: Slot[]) => items.some((i) => s.includes(i.slot));
  const missing: string[] = [];
  if (!has("top", "mid_layer", "one_piece")) missing.push("Oberteile");
  if (!has("bottom", "one_piece")) missing.push("Hosen");
  if (!has("shoes")) missing.push("Schuhe");
  if (!missing.length) return null;
  return `Für ein vollständiges Outfit fehlen passende ${missing.join(", ").replace(/, ([^,]*)$/, " und $1")} (verfügbar, passend zu Temperatur und Auswahl). Ergänze sie im Kleiderschrank, prüfe ihre Kategorie oder lockere die Kriterien.`;
}

