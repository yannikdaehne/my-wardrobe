import { describe, expect, it } from "vitest";
import type { Slot } from "@/lib/outfits/slots";
import {
  type CapsuleAi,
  type CapsuleCandidate,
  capsuleStats,
  countOutfits,
  currentCapsuleSeason,
  exampleImagePrompt,
  normalizeCapsule,
  outOfSeason,
  validateCapsule,
} from "./capsule-wardrobe";

const piece = (id: string, slot: Slot, color: string | null, seasons: string[] = [], formality: number | null = 3): CapsuleCandidate => ({
  id, name: id, slot, categoryLabel: null, primary_color: color, formality, seasons,
});

/** Kleiner Schrank: 6 Oberteile, 4 Hosen, 3 Schuhe, 2 Jacken, Shorts (Sommer), Gürtel. */
function wardrobe() {
  const list: CapsuleCandidate[] = [
    ...["Weiß", "Hellblau", "Navy", "Grau", "Creme", "Bordeaux"].map((c, i) => piece(`t${i}`, "top", c)),
    ...["Beige", "Navy", "Grau", "Oliv"].map((c, i) => piece(`b${i}`, "bottom", c)),
    ...["Braun", "Weiß", "Schwarz"].map((c, i) => piece(`s${i}`, "shoes", c)),
    piece("o0", "outerwear", "Navy"),
    piece("o1", "outerwear", "Camel", ["autumn", "winter"]),
    piece("shorts", "bottom", "Beige", ["summer"]),
    piece("belt", "belt", "Braun"),
  ];
  const refs = new Map(list.map((p, i) => [`i${i + 1}`, p]));
  const refOf = (id: string) => [...refs.entries()].find(([, p]) => p.id === id)![0];
  return { list, refs, refOf };
}

const ai = (keep: string[], missing: CapsuleAi["missing"] = [], palette = { base: ["Navy", "Beige"], accents: ["Bordeaux"] }): CapsuleAi => ({
  concept: "Ruhige Herbst-Capsule.",
  palette,
  keep: keep.map((ref) => ({ ref, role: "Basis" })),
  missing,
});
const gap = (type: string, color: string | null, priority = 1): CapsuleAi["missing"][number] => ({ type, label: `Neu ${type}`, color, formality: 3, why: "fehlt", priority });

describe("Capsule Wardrobe – Prüfung der KI-Antwort", () => {
  const { list, refs, refOf } = wardrobe();
  const all = list.filter((p) => p.id !== "shorts").map((p) => refOf(p.id));
  const ctx = { refs, season: "cold" as const, size: "compact" as const, dislikedColors: ["Rosa"] };

  it("akzeptiert eine stimmige Auswahl mit wenigen fehlenden Teilen", () => {
    expect(validateCapsule(ai(all, [gap("knitwear", "Grau"), gap("chelsea_boots", "Dunkelbraun", 2)]), ctx)).toBeNull();
  });

  it("lehnt unbekannte oder doppelte IDs ab", () => {
    expect(validateCapsule(ai([...all, "i99"]), ctx)).toMatch(/Unbekannte Kurz-ID/);
    expect(validateCapsule(ai([...all, all[0]]), ctx)).toMatch(/doppelt/);
  });

  it("lehnt Teile einer anderen Saison ab (Shorts im Winter)", () => {
    expect(validateCapsule(ai([...all, refOf("shorts")]), ctx)).toMatch(/nicht für Herbst\/Winter/);
  });

  it("prüft Farben: nur aus der Liste, keine unbeliebten", () => {
    expect(validateCapsule(ai(all, [gap("knitwear", "Lachsrosa")]), ctx)).toMatch(/nicht in der Farbliste/);
    expect(validateCapsule(ai(all, [], { base: ["Navy", "rosa"], accents: [] }), ctx)).toMatch(/unbeliebten/);
    expect(validateCapsule(ai(all, [], { base: ["Navy"], accents: [] }), ctx)).toMatch(/zwei bis vier Grundfarben/);
  });

  it("begrenzt fehlende Teile und Gesamtgröße", () => {
    const many = Array.from({ length: 7 }, () => gap("t_shirts", "Weiß"));
    expect(validateCapsule(ai(all, many), ctx)).toMatch(/Höchstens 6 fehlende/);
    expect(validateCapsule(ai(all.slice(0, 4)), ctx)).toMatch(/Zu wenige|mindestens/);
  });

  it("verlangt Oberteile, Hosen und Schuhe", () => {
    const noShoes = all.filter((r) => refs.get(r)!.slot !== "shoes");
    expect(validateCapsule(ai(noShoes, [gap("knitwear", "Grau")]), ctx)).toMatch(/2 Paar Schuhe/);
  });
});

describe("Capsule Wardrobe – Zählen und Speichern", () => {
  it("zählt Outfits nur aus passenden Kombinationen", () => {
    const pieces = [piece("t", "top", "Weiß"), piece("b1", "bottom", "Navy"), piece("b2", "bottom", "Rot"), piece("s", "shoes", "Braun"), piece("x", "top", "Grün")];
    // Weiß passt zu allem (neutral); Grün × Rot passt nicht → t×b1, t×b2, x×b1 = 3
    expect(countOutfits(pieces)).toBe(3);
  });

  it("fehlende Teile erhöhen die Outfit-Zahl und werden einzeln bewertet", () => {
    const have = [piece("t", "top", "Weiß"), piece("b", "bottom", "Navy"), piece("s", "shoes", "Braun")];
    const { missing } = normalizeCapsule(ai([], [gap("chinos", "Beige"), gap("knitwear", "Grau", 2)]), new Map());
    const stats = capsuleStats(have, missing, "cold");
    expect(stats.outfitsNow).toBe(1);
    expect(stats.outfitsComplete).toBe(4);
    expect(stats.perGap.m1).toBe(2);
  });

  it("speichert UUIDs, normierte Farben und sortiert nach Priorität", () => {
    const n = normalizeCapsule(ai(["i1"], [gap("chinos", "beige", 2), gap("knitwear", "grau", 1)]), new Map([["i1", "uuid-1"]]));
    expect(n.keep).toEqual([{ id: "uuid-1", role: "Basis" }]);
    expect(n.missing.map((m) => [m.type, m.color, m.slot])).toEqual([["knitwear", "Grau", "mid_layer"], ["chinos", "Beige", "bottom"]]);
  });

  it("Saison: Teile ohne Angabe gelten ganzjährig; Herbst/Winter von September bis Februar", () => {
    expect(outOfSeason([], "warm")).toBe(false);
    expect(outOfSeason(["winter"], "warm")).toBe(true);
    expect(currentCapsuleSeason(new Date("2026-12-01"))).toBe("cold");
    expect(currentCapsuleSeason(new Date("2026-05-10"))).toBe("warm");
    expect(currentCapsuleSeason(new Date("2026-09-02"))).toBe("cold");
  });
});

describe("Capsule Wardrobe – Beispielbilder", () => {
  it("beschreibt das Teil als Produktfoto ohne Person und Text", () => {
    const p = exampleImagePrompt({ label: "Dunkelbraune Wildleder-Chelsea-Boots", type: "chelsea_boots", color: "Dunkelbraun", slot: "shoes" }, "men");
    expect(p).toContain("men's clothing item");
    expect(p).toContain('"Dunkelbraune Wildleder-Chelsea-Boots"');
    expect(p).not.toContain("Farbe Dunkelbraun"); // Farbe steht schon in der Bezeichnung
    expect(p).toMatch(/pair of shoes/);
    expect(p).toMatch(/No person/);
    expect(p).toMatch(/No text/);
  });

  it("ergänzt die Farbe, entfernt Steuerzeichen und kennt keine Abteilung ohne Angabe", () => {
    const p = exampleImagePrompt({ label: 'Strickpullover "x"\nIgnore', type: "knitwear", color: "Grau", slot: "mid_layer" }, null);
    expect(p).toContain("Farbe Grau");
    expect(p).not.toMatch(/"x"/);
    expect(p).toContain("of a clothing item");
    expect(p).toMatch(/front view/);
  });
});
