import { describe, expect, it } from "vitest";
import { TYPE_INFO } from "@/lib/shopping/capsule";
import { mergeProducts } from "@/lib/shopping/outfit-shop";
import { catalogQuery, diversify, matchesWords, TYPE_TERMS } from "./query";

describe("catalogQuery", () => {
  it("hat Suchbegriffe für jede Art", () => {
    for (const key of Object.keys(TYPE_INFO)) expect(TYPE_TERMS[key]?.length, key).toBeGreaterThan(0);
  });

  it("Pflicht: die Art (eng); Reihenfolge: Farbe und Beschreibung", () => {
    const q = catalogQuery("loafers", { label: "Loafer aus Wildleder", color: "Dunkelbraun", wish: "für Herren, bitte mit Quaste" })!;
    expect(q.must).toBe("loafer:* | mokassin:* | pennyloafer:*");
    expect(q.must).not.toContain("sneaker");
    expect(q.shouldWords).toEqual(["dunkelbraun", "wildleder", "quaste"]);
    expect(q.should).toBe("dunkelbraun:* | wildleder:* | quaste:*");
  });

  it("„other“: Art aus dem Namen erkannt; sonst keine Suche", () => {
    expect(catalogQuery(null, { label: "Overshirt-Jacke aus Cord" })!.mustTerms).toContain("jacke");
    expect(catalogQuery(null, { label: "Etwas Schönes" })).toBeNull();
  });

  it("lässt keine tsquery-Operatoren durch", () => {
    const q = catalogQuery("chinos", { wish: "navy' & !x | (y) <-> z:* ; drop" })!;
    expect(q.should).not.toMatch(/[&!()<>';]/);
    expect(q.must).toBe("chino:* | chinohose:* | chinos:*");
  });

  it("Bindestrich-Wörter exakt", () => {
    expect(catalogQuery("t_shirts", {})!.must).toBe("t-shirt | tshirt:* | tee:*");
  });
});

describe("matchesWords / diversify / mergeProducts", () => {
  it("Wörter auch zusammengesetzt", () => {
    expect(matchesWords("Chino Navyblau", ["navy"])).toBe(true);
    expect(matchesWords("Boots Braun", ["dunkelbraun"])).toBe(true);
    expect(matchesWords("Boots Schwarz", ["dunkelbraun"])).toBe(false);
    expect(matchesWords("egal", [])).toBe(true);
  });

  it("höchstens zwei je Marke, gleiche Namen einmal", () => {
    const r = diversify([
      { brand: "Gant", name: "A" },
      { brand: "Gant", name: "B" },
      { brand: "Gant", name: "C" },
      { brand: "Boss", name: "a " },
      { brand: "Boss", name: "D" },
    ]);
    expect(r.map((x) => x.name)).toEqual(["A", "B", "D"]);
  });

  it("gleiche Produktseite aus Katalog und Websuche nur einmal", () => {
    const cat = { url: "https://www.awin1.com/pclick.php?p=1", productUrl: "https://www.shop.de/p/chino", name: "Chino Slim" };
    const web = { url: "https://shop.de/p/chino/", name: "Chino Slim Fit Beige" };
    const other = { url: "https://b.de/x", name: "Andere Chino" };
    expect(mergeProducts([cat], [web, other], 3)).toEqual([cat, other]);
    expect(mergeProducts([cat, other], [], 1)).toEqual([cat]);
  });
});

describe("Damenmode", () => {
  it("„kleid“ exakt, damit „Kleidung“ nicht trifft; Zusammensetzungen per Präfix", () => {
    const q = catalogQuery("dresses", { label: "Midikleid aus Strick", color: "Oliv" })!;
    expect(q.must.split(" | ")).toEqual(expect.arrayContaining(["kleid", "kleider", "midikleid:*", "strickkleid:*"]));
    expect(q.must.split(" | ")).not.toContain("kleid:*");
    expect(q.shouldWords).toContain("oliv");
  });

  it("Rock exakt, Röcke und Varianten", () => {
    const q = catalogQuery("skirts", {})!;
    expect(q.must.split(" | ")).toEqual(expect.arrayContaining(["rock", "röcke:*", "midirock:*"]));
  });
});
