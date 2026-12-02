import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CatalogCollector, CsvParser, detectDelimiter, headerKeys, jsonLineRecord, mapRecord, parseGender, parseInStock, parsePrice, parseSizes, safeHttpsUrl, toRecord } from "./feed";

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");

/** CSV in Blöcken einlesen (wie beim Herunterladen) und sammeln. */
function collectCsv(text: string, chunk = 37) {
  const parser = new CsvParser();
  const records: string[][] = [];
  for (let i = 0; i < text.length; i += chunk) records.push(...parser.push(text.slice(i, i + chunk)));
  records.push(...parser.end());
  const keys = headerKeys(records[0]);
  const c = new CatalogCollector();
  for (const values of records.slice(1)) c.add(mapRecord(toRecord(keys, values), { merchant: "Fallback" }));
  return { c, records };
}

describe("CsvParser", () => {
  it("liest Anführungszeichen, doppelte \"\" und Zeilenumbrüche im Feld – unabhängig von den Blockgrenzen", () => {
    const text = 'a,b,c\n"x, y","sag ""hallo""","zeile1\nzeile2"\r\n1,2,3\n';
    for (const chunk of [1, 2, 3, 5, 100]) {
      const p = new CsvParser();
      const out: string[][] = [];
      for (let i = 0; i < text.length; i += chunk) out.push(...p.push(text.slice(i, i + chunk)));
      out.push(...p.end());
      expect(out).toEqual([["a", "b", "c"], ["x, y", 'sag "hallo"', "zeile1\nzeile2"], ["1", "2", "3"]]);
    }
  });

  it("erkennt das Trennzeichen", () => {
    expect(detectDelimiter("a\tb\tc")).toBe("\t");
    expect(detectDelimiter("a|b|c")).toBe("|");
    expect(detectDelimiter('"a;b",c,d')).toBe(",");
    expect(detectDelimiter("a;b;c")).toBe(";");
  });
});

describe("Feldwerte", () => {
  it("Preise in deutschen und englischen Schreibweisen", () => {
    expect(parsePrice("59,95")).toEqual({ value: 59.95, currency: null });
    expect(parsePrice("1.299,00 €")).toEqual({ value: 1299, currency: "EUR" });
    expect(parsePrice("1,299.00 USD")).toEqual({ value: 1299, currency: "USD" });
    expect(parsePrice("EUR89.95")).toEqual({ value: 89.95, currency: "EUR" });
    expect(parsePrice("0")).toBeNull();
    expect(parsePrice("")).toBeNull();
  });

  it("Abteilung, Lieferbarkeit, Größen, Links", () => {
    expect(parseGender("Male")).toBe("men");
    expect(parseGender("Damen")).toBe("women");
    expect(parseGender("unisex")).toBe("unisex");
    expect(parseInStock("0", null)).toBe(false);
    expect(parseInStock("in stock", null)).toBe(true);
    expect(parseInStock("out_of_stock", null)).toBe(false);
    expect(parseInStock("1", "0")).toBe(false);
    expect(parseSizes("S, M | l;Größe 42")).toEqual(["S", "M", "L", "42"]);
    expect(safeHttpsUrl("http://x.example/a")).toBeNull();
    expect(safeHttpsUrl("javascript:alert(1)")).toBeNull();
    expect(safeHttpsUrl("https://user:pw@x.example/a")).toBeNull();
    expect(safeHttpsUrl("//cdn.example/bild.jpg")).toBe("https://cdn.example/bild.jpg");
  });
});

describe("Awin-Feed (Standardformat, eine Zeile je Größe)", () => {
  const { c, records } = collectCsv(fixture("awin-sample.csv"));
  const products = [...c.products.values()];

  it("liest alle Zeilen, auch mehrzeilige Beschreibungen", () => {
    expect(records.length).toBe(9);
    expect(c.rows).toBe(8);
  });

  it("übernimmt nur Mode für Erwachsene mit https-Links", () => {
    expect(products.map((p) => p.name).sort()).toEqual(['Chelsea Boots aus Wildleder', 'Chino "Slim Fit", Stretch', "Wickelkleid aus Viskose"]);
  });

  it("fasst Größenvarianten zusammen – nur lieferbare Größen", () => {
    const chino = products.find((p) => p.name.startsWith("Chino"))!;
    expect(chino).toMatchObject({
      externalId: "CH-1",
      merchant: "Beispielshop",
      brand: "Gant",
      url: "https://www.awin1.com/pclick.php?p=1001&a=999&m=11590",
      productUrl: "https://www.beispielshop.de/p/chino-slim-beige",
      imageUrl: "https://img.beispielshop.de/chino-beige.jpg",
      price: 89.95,
      oldPrice: 119.95,
      currency: "EUR",
      color: "Beige",
      gender: "men",
      inStock: true,
    });
    expect(chino.sizes).toEqual(["32/32", "33/32"]);
  });

  it("deutsche Preise, Größenlisten; unsichere Bildlinks werden verworfen", () => {
    const boots = products.find((p) => p.name.startsWith("Chelsea"))!;
    expect(boots.price).toBe(149);
    expect(boots.sizes).toEqual(["42", "43", "44"]);
    expect(boots.description).toBe("Chelsea Boots mit Gummizug");
    const kleid = products.find((p) => p.name.startsWith("Wickel"))!;
    expect(kleid.imageUrl).toBeNull();
    expect(kleid.gender).toBe("women");
  });
});

describe("Google-Format (JSON Lines)", () => {
  const c = new CatalogCollector();
  for (const line of fixture("google-sample.jsonl").split("\n").filter(Boolean)) {
    const r = jsonLineRecord(line);
    c.add(r ? mapRecord(r, { merchant: "Markenshop" }) : null);
  }
  const products = [...c.products.values()];

  it("liest Angebotspreis, Streichpreis, Gruppe und Größen; Babyartikel und kaputte Zeilen fallen weg", () => {
    expect(products).toHaveLength(2);
    const pulli = products.find((p) => p.externalId === "G-100")!;
    expect(pulli).toMatchObject({ price: 79, oldPrice: 99, merchant: "Markenshop", gender: "men", color: "Navy", sizes: ["M"], inStock: true });
    const belt = products.find((p) => p.externalId === "G-200")!;
    expect(belt).toMatchObject({ price: 45, gender: "unisex", url: "https://www.markenshop.example/guertel" });
    expect(c.skipped).toBe(2);
  });
});
