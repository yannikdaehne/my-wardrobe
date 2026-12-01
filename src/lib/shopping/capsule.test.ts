import { describe, expect, it } from "vitest";
import { buildCapsule, type CapsulePiece, type CapsuleProfile, matchCapsule } from "./capsule";
import { seasonFocus } from "./season";

const profile = (p: Partial<CapsuleProfile> = {}): CapsuleProfile => ({
  department: "men", dressCode: null, styles: [], hobbies: [], dislikedColors: [], preferredColors: [], ...p,
});
const piece = (id: string, typeSlug: string, slot: CapsulePiece["slot"], color: string | null, extra: Partial<CapsulePiece> = {}): CapsulePiece => ({
  id, name: id, typeSlug, slot, categoryLabel: null, primary_color: color, formality: null, seasons: [], ...extra,
});

describe("Grundgarderobe aus dem Profil", () => {
  it("Herren-Basis ohne besondere Angaben", () => {
    const keys = buildCapsule(profile()).map((i) => i.key);
    expect(keys).toEqual(expect.arrayContaining(["shirts", "chinos", "jeans", "sneakers", "winter_coat"]));
    expect(keys).not.toContain("blazer");
  });

  it("Kleiderordnung, Stil und Hobbys ergänzen die Liste", () => {
    const c = buildCapsule(profile({ dressCode: "business_casual", dressCodeLabel: "Business Casual", styles: ["old_money"], hobbies: ["Wandern", "Golf"] }));
    const by = Object.fromEntries(c.map((i) => [i.key, i]));
    expect(by.blazer.because).toBe("Business Casual");
    expect(by.shirts.quantity).toBe(3);
    expect(by.loafers).toBeDefined();
    expect(by.sneakers).toBeUndefined();
    expect(by.hiking_shoes.because).toBe("Wandern");
    expect(by.golf_shoes).toBeDefined();
    expect(by.polo.quantity).toBe(2);
  });

  it("Damenmode hat eigene Basis", () => {
    const keys = buildCapsule(profile({ department: "women", dressCode: "business" })).map((i) => i.key);
    expect(keys).toEqual(expect.arrayContaining(["blouses", "dress", "skirt", "suit"]));
    expect(keys).not.toContain("ties");
  });

  it("unbeliebte Farben fallen raus, Lieblingsfarben werden zur Idee", () => {
    const c = buildCapsule(profile({ dislikedColors: ["weiß"], preferredColors: ["Hellblau"] }));
    const shirts = c.find((i) => i.key === "shirts")!;
    expect(shirts.colors).not.toContain("Weiß");
    expect(shirts.idea.color).toBe("Hellblau");
  });
});

describe("Abgleich mit dem Schrank", () => {
  const nov = seasonFocus(new Date(2026, 10, 30));
  const jul = seasonFocus(new Date(2026, 6, 1));
  const wardrobe = [
    piece("hemd1", "shirts", "top", "Weiß", { formality: 3 }),
    piece("chino1", "chinos", "bottom", "Beige", { formality: 3 }),
    piece("loafer", "loafers", "shoes", "Braun", { formality: 3 }),
    piece("pink-shirt", "shirts", "top", "Rosa", { formality: 3 }),
    piece("wanderschuh", "sport_shoes", "shoes", "Grau", { name: "Wanderschuh Gore-Tex" }),
  ];

  it("zählt vorhandene Teile nur einmal und nur, wenn sie passen", () => {
    const s = matchCapsule(buildCapsule(profile({ hobbies: ["Wandern"] })), wardrobe, nov);
    const by = Object.fromEntries(s.entries.map((e) => [e.item.key, e]));
    expect(by.shirts.have).toEqual(["hemd1"]); // rosa Hemd zählt nicht als „helles Hemd“
    expect(by.shirts.missing).toBe(1);
    expect(by.leather_shoes.have).toEqual(["loafer"]);
    expect(by.hiking_shoes.have).toEqual(["wanderschuh"]);
    expect(by.rain_jacket.have).toEqual([]); // Wanderschuh ist keine Jacke
    expect(s.haveUnits).toBe(4);
  });

  it("richtet sich nach der Jahreszeit: im Juli kein Wintermantel unter „jetzt“", () => {
    const julStatus = matchCapsule(buildCapsule(profile()), wardrobe, jul);
    expect(julStatus.missingNow.some((e) => e.item.key === "winter_coat")).toBe(false);
    expect(julStatus.missingLater.some((e) => e.item.key === "winter_coat")).toBe(true);
    const novStatus = matchCapsule(buildCapsule(profile()), wardrobe, nov);
    expect(novStatus.missingNow.some((e) => e.item.key === "winter_coat")).toBe(true);
    expect(novStatus.missingNow.some((e) => e.item.key === "shorts")).toBe(false);
  });

  it("Arbeitsalltag steht vorn", () => {
    const s = matchCapsule(buildCapsule(profile({ dressCode: "business_casual", dressCodeLabel: "Business Casual" })), wardrobe, nov);
    expect(s.missingNow[0].item.reason).toBe("Arbeitsalltag");
  });
});

describe("Art ohne Unterkategorie", () => {
  it("erkennt die Art am Namen, nur im passenden Bereich", async () => {
    const { typeOf } = await import("./capsule");
    expect(typeOf({ typeSlug: "shoes", name: "Braune Wildleder-Loafer", slot: "shoes" })).toBe("loafers");
    expect(typeOf({ typeSlug: "tops", name: "Navy Oxford-Hemd", slot: "top" })).toBe("shirts");
    expect(typeOf({ typeSlug: "accessories", name: "Brauner Ledergürtel", slot: "accessory" })).toBe("belts");
    expect(typeOf({ typeSlug: "chinos", name: "Chino", slot: "bottom" })).toBe("chinos");
    expect(typeOf({ typeSlug: "shoes", name: "Hemd-Schuh", slot: "shoes" })).toBe("shoes");
  });
});
