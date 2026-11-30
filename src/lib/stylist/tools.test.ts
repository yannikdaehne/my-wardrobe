import { describe, expect, it } from "vitest";
import { isUserProvidedUrl, resolveOutfit, STYLIST_TOOLS, stylistRequestSchema, toolInputSchemas } from "./tools";

describe("Stylist-Werkzeuge", () => {
  const toId = new Map([["i1", "top"], ["i2", "bottom"], ["i3", "shoes"]]);
  const slotOf = new Map([["top", "top"], ["bottom", "bottom"], ["shoes", "shoes"]] as const);

  it("bildet Kurz-IDs auf echte Teile ab und prüft Vollständigkeit", () => {
    const ok = resolveOutfit(["i3", "i1", "i2"], toId, slotOf);
    expect(ok.ok && ok.items.map((i) => i.itemId)).toEqual(["top", "bottom", "shoes"]);
    const bad = resolveOutfit(["i1", "i2"], toId, slotOf);
    expect(!bad.ok && bad.error).toMatch(/Schuhe/);
    const invented = resolveOutfit(["i1", "i2", "i3", "i77"], toId, slotOf);
    expect(!invented.ok && invented.error).toMatch(/i77/);
  });

  it("erlaubt nur Links, die der Nutzer selbst geschickt hat", () => {
    const texts = ["Passt das? https://www.shop.example/p/hemd-123?utm_source=x"];
    expect(isUserProvidedUrl("https://shop.example/p/hemd-123", texts)).toBe(true);
    expect(isUserProvidedUrl("https://evil.example/steal", texts)).toBe(false);
    expect(isUserProvidedUrl("http://169.254.169.254/latest", texts)).toBe(false);
  });

  it("Werkzeugschemata sind strikt und passen zu den Zod-Prüfungen", () => {
    for (const t of STYLIST_TOOLS) {
      expect(t.strict).toBe(true);
      expect((t.input_schema as { additionalProperties?: boolean }).additionalProperties).toBe(false);
      expect(t.name in toolInputSchemas).toBe(true);
    }
    expect(toolInputSchemas.show_outfit.safeParse({ name: "x", item_refs: [], rationale: "" }).success).toBe(false);
  });

  it("begrenzt Anfragen (Länge, Bildtyp, Anzahl)", () => {
    expect(stylistRequestSchema.safeParse({ message: "  " }).success).toBe(false);
    expect(stylistRequestSchema.safeParse({ message: "Hallo", images: [{ mediaType: "image/gif", data: "AAAA" }] }).success).toBe(false);
    expect(stylistRequestSchema.safeParse({ message: "Hallo", images: Array(4).fill({ mediaType: "image/jpeg", data: "AAAA" }) }).success).toBe(false);
    expect(stylistRequestSchema.parse({ message: "Hallo" })).toMatchObject({ sessionId: null, images: [] });
  });
});
