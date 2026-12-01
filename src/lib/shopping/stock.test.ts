import { describe, expect, it } from "vitest";
import { checkStock, pathChanged, shopifyJsonUrl, shopifyStock, sizeFieldFor, sizeMatches } from "./stock";

const page = (data: unknown) => `<html><head><script type="application/ld+json">${JSON.stringify(data)}</script></head><body></body></html>`;
const offer = (availability: string, size?: string) => ({ "@type": "Offer", price: 99, availability: `https://schema.org/${availability}`, ...(size ? { size } : {}) });

describe("Größen vergleichen", () => {
  it("Buchstaben exakt, Zahlen als Folge", () => {
    expect(sizeMatches("M", "M")).toBe(true);
    expect(sizeMatches("L", "XL")).toBe(false);
    expect(sizeMatches("M", "Gr. M")).toBe(true);
    expect(sizeMatches("43", "43 EU")).toBe(true);
    expect(sizeMatches("43", "43 1/3")).toBe(false);
    expect(sizeMatches("32/32", "W32 L32")).toBe(true);
    expect(sizeMatches("32/32", "W32 L34")).toBe(false);
    expect(sizeMatches("42,5", "42.5")).toBe(true);
  });

  it("Profilgröße je Bereich", () => {
    expect(sizeFieldFor("top", "shirts")).toBe("shirt");
    expect(sizeFieldFor("mid_layer", "knitwear")).toBe("top");
    expect(sizeFieldFor("outerwear", "wool_coats")).toBe("jacket");
    expect(sizeFieldFor("shoes", "loafers")).toBe("shoes");
    expect(sizeFieldFor("belt", "belts")).toBeNull();
  });
});

describe("Verfügbarkeit einer Produktseite", () => {
  it("Größe lieferbar bzw. nicht lieferbar (ProductGroup mit Varianten)", () => {
    const html = page({
      "@type": "ProductGroup",
      name: "Sakko",
      image: "https://shop.de/a.jpg",
      hasVariant: [
        { "@type": "Product", size: "48", offers: offer("InStock") },
        { "@type": "Product", size: "50", offers: offer("OutOfStock") },
        { "@type": "Product", size: "52", offers: offer("InStock") },
      ],
    });
    expect(checkStock(html, { wantedSize: "52", pathChanged: false })).toMatchObject({ status: "size_available", sizesInStock: ["48", "52"], image: "https://shop.de/a.jpg", price: 99, currency: "EUR" });
    expect(checkStock(html, { wantedSize: "50", pathChanged: false }).status).toBe("size_unavailable");
  });

  it("Preis: in der gewünschten Größe, sonst das günstigste lieferbare Angebot", () => {
    const html = page({ "@type": "Product", offers: [{ ...offer("InStock", "40"), price: 120 }, { ...offer("InStock", "41"), price: 135 }, { ...offer("OutOfStock", "42"), price: 99 }] });
    expect(checkStock(html, { wantedSize: "41", pathChanged: false }).price).toBe(135);
    expect(checkStock(html, { wantedSize: null, pathChanged: false }).price).toBe(120);
  });

  it("Größen in AggregateOffer und @graph", () => {
    const html = page({ "@graph": [{ "@type": "Product", offers: { "@type": "AggregateOffer", offers: [offer("InStock", "M"), offer("SoldOut", "L")] } }] });
    expect(checkStock(html, { wantedSize: "M", pathChanged: false }).status).toBe("size_available");
    expect(checkStock(html, { wantedSize: "L", pathChanged: false }).status).toBe("size_unavailable");
  });

  it("ausverkauft, ohne Größenangaben, ohne Profilgröße", () => {
    expect(checkStock(page({ "@type": "Product", offers: offer("OutOfStock") }), { wantedSize: "M", pathChanged: false }).status).toBe("sold_out");
    expect(checkStock(page({ "@type": "Product", offers: offer("InStock") }), { wantedSize: "M", pathChanged: false }).status).toBe("available");
    expect(checkStock(page({ "@type": "Product", offers: [offer("InStock", "S")] }), { wantedSize: null, pathChanged: false }).status).toBe("available");
  });

  it("keine Produktdaten: nach Weiterleitung keine Produktseite, sonst nicht prüfbar", () => {
    expect(checkStock("<html>Kategorie</html>", { wantedSize: null, pathChanged: true }).status).toBe("not_product");
    expect(checkStock("<html>…</html>", { wantedSize: null, pathChanged: false }).status).toBe("unknown");
    expect(checkStock(page({ "@type": "Product", offers: { "@type": "Offer", price: 5 } }), { wantedSize: null, pathChanged: false }).status).toBe("unknown");
    expect(checkStock('<script type="application/ld+json">{kaputt</script>', { wantedSize: null, pathChanged: false }).status).toBe("unknown");
  });

  it("erkennt Weiterleitungen auf andere Pfade", () => {
    expect(pathChanged("https://www.shop.de/p/sakko-123", "https://shop.de/p/sakko-123/")).toBe(false);
    expect(pathChanged("https://shop.de/p/sakko-123", "https://shop.de/herren/sakkos")).toBe(true);
  });
});

describe("Shopify-Produktdaten", () => {
  const data = {
    options: [{ name: "Farbe" }, { name: "Größe" }],
    variants: [
      { available: true, option1: "Braun", option2: "50" },
      { available: false, option1: "Braun", option2: "52" },
      { available: true, option1: "Braun", option2: "54" },
    ],
  };
  it("Größe je Variante", () => {
    expect(shopifyStock(data, "54")).toEqual({ status: "size_available", sizesInStock: ["50", "54"] });
    expect(shopifyStock(data, "52")?.status).toBe("size_unavailable");
    expect(shopifyStock({ variants: [{ available: false, title: "Default Title" }] }, null)?.status).toBe("sold_out");
    expect(shopifyStock({ variants: [{ available: true, title: "Default Title" }] }, "M")?.status).toBe("available");
    expect(shopifyStock({}, "M")).toBeNull();
  });
  it("erkennt Shopify-Produktpfade", () => {
    expect(shopifyJsonUrl("https://tweedshop.de/products/tweed-sakko-x")).toBe("https://tweedshop.de/products/tweed-sakko-x.js");
    expect(shopifyJsonUrl("https://shop.de/de-de/collections/herren/products/sakko?variant=1")).toBe("https://shop.de/de-de/products/sakko.js");
    expect(shopifyJsonUrl("https://shop.de/p/sakko-123")).toBeNull();
  });
});
