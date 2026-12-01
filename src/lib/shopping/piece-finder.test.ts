import { describe, expect, it } from "vitest";
import { resolvePieceType, wantedSizeFor } from "./piece-finder";

describe("Passendes Teil finden – Art und Größe", () => {
  it("löst allgemeine Bereiche und genaue Arten auf", () => {
    expect(resolvePieceType("slot:shoes")).toMatchObject({ slot: "shoes", typeSlug: null, category: "shoes", label: "Schuhe" });
    expect(resolvePieceType("loafers")).toMatchObject({ slot: "shoes", typeSlug: "loafers", category: "shoes" });
    expect(resolvePieceType("raumanzug")).toBeNull();
  });

  it("nimmt die passende Größe aus dem Stilprofil", () => {
    const sizes = { shoes: "43", top: "L", shirt: "41", bottom: "32/32", jacket: "52" };
    expect(wantedSizeFor(resolvePieceType("slot:shoes")!, sizes)).toBe("43");
    expect(wantedSizeFor(resolvePieceType("shirts")!, sizes)).toBe("41");
    expect(wantedSizeFor(resolvePieceType("knitwear")!, sizes)).toBe("L");
    expect(wantedSizeFor(resolvePieceType("wool_coats")!, sizes)).toBe("52");
    expect(wantedSizeFor(resolvePieceType("belts")!, sizes)).toBeNull();
    expect(wantedSizeFor(resolvePieceType("chinos")!, {})).toBeNull();
  });
});
