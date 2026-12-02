import { describe, expect, it } from "vitest";
import { TYPE_INFO, typesFor } from "./capsule";
import { sizeFieldFor } from "./stock";
import { GENERAL_TYPES, resolvePieceType } from "./piece-finder";

describe("Damenmode in den Arten", () => {
  it("Herren bekommen keine reinen Damenarten angeboten, Damen und „beides“ alle", () => {
    const men = typesFor("men").map(([k]) => k);
    expect(men).not.toContain("dresses");
    expect(men).not.toContain("pumps");
    expect(men).toContain("chinos");
    expect(typesFor("women").map(([k]) => k)).toEqual(expect.arrayContaining(["dresses", "skirts", "blouses", "pumps", "chinos"]));
    expect(typesFor(null)).toHaveLength(Object.keys(TYPE_INFO).length);
    expect(typesFor("all")).toHaveLength(Object.keys(TYPE_INFO).length);
  });

  it("Kleider und Jumpsuits sind Einteiler, Röcke unten, Blusen oben", () => {
    expect(TYPE_INFO.dresses.slot).toBe("one_piece");
    expect(TYPE_INFO.jumpsuits.slot).toBe("one_piece");
    expect(TYPE_INFO.skirts.slot).toBe("bottom");
    expect(TYPE_INFO.blouses.slot).toBe("top");
    expect(resolvePieceType("dresses")).toMatchObject({ label: "Kleider", slot: "one_piece", typeSlug: "dresses" });
  });

  it("Größen: Kleider, Jumpsuits und Röcke nach Kleidergröße, Blusen nach Oberteilgröße", () => {
    expect(sizeFieldFor("one_piece", "dresses")).toBe("dress");
    expect(sizeFieldFor("bottom", "skirts")).toBe("dress");
    expect(sizeFieldFor("top", "blouses")).toBe("top");
    expect(sizeFieldFor("bottom", "chinos")).toBe("bottom");
    expect(sizeFieldFor("one_piece", "suits")).toBe("jacket");
  });

  it("allgemeine Bereiche nennen Damen- und Herrenmode", () => {
    expect(GENERAL_TYPES.find((g) => g.key === "slot:one_piece")?.label).toBe("Anzug oder Kleid");
    expect(GENERAL_TYPES.find((g) => g.key === "slot:bottom")?.label).toBe("Hose oder Rock");
  });
});
