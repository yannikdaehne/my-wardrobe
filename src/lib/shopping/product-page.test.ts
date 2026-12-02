import { describe, expect, it } from "vitest";
import { departmentKey, departmentMatches, detectGender, genderOfText, looksLikeListingUrl, rejectedReasons } from "./product-page";

describe("Produktseite oder Liste?", () => {
  it("erkennt Such- und Kategorieseiten an der Adresse", () => {
    for (const u of [
      "https://www.zalando.de/catalog/?q=chino+herren",
      "https://www.otto.de/suche/chino%20herren/",
      "https://www.amazon.de/s?k=chino+herren",
      "https://www.aboutyou.de/c/maenner/bekleidung/hosen/chinos-20226",
      "https://shop.example.de/collections/chinos",
      "https://www.peek-cloppenburg.de/de/herren/hosen",
      "https://www.zalando.de/herren/",
      "https://www.example.de/",
      "https://www.example.de/marken/lloyd/",
      "https://www.example.de/sale/herren-schuhe/",
      "kein link",
    ]) expect(looksLikeListingUrl(u), u).toBe(true);
  });

  it("lässt Produktadressen durch", () => {
    for (const u of [
      "https://www.zalando.de/lloyd-chelsea-boots-dark-brown-ll112n0aa-o11.html",
      "https://www.otto.de/p/redpoint-chinohose-jasper-1234567/",
      "https://www.amazon.de/dp/B0C1234567",
      "https://www.aboutyou.de/p/tommy-hilfiger/chino-denton-12345678",
      "https://shop.example.de/collections/chinos/products/slim-chino-navy",
      "https://shop.example.de/products/slim-chino-navy",
      "https://www.example.de/sale/herren/chino-navy-123456.html",
      "https://www.bergzeit.de/p/mazine-herren-chino-hose/1158440/",
    ]) expect(looksLikeListingUrl(u), u).toBe(false);
  });
});

describe("Herren oder Damen?", () => {
  it("liest eindeutige Hinweise aus Texten", () => {
    expect(genderOfText("Damen Chino Slim")).toBe("women");
    expect(genderOfText("Herren-Chino")).toBe("men");
    expect(genderOfText("Women's Wool Coat")).toBe("women");
    expect(genderOfText("Men's Oxford Shirt")).toBe("men");
    expect(genderOfText("Damenschuhe Chelsea")).toBe("women");
    expect(genderOfText("Unisex Beanie")).toBe("unisex");
    expect(genderOfText("Mode für Damen und Herren")).toBeNull();
    expect(genderOfText("Chelsea Boots braun")).toBeNull();
  });

  it("nimmt die erste eindeutige Quelle", () => {
    expect(detectGender([null, "Shop für Damen und Herren", "herren hosen chino"])).toBe("men");
    expect(detectGender(["female", "herren"])).toBe("women");
    expect(detectGender([null, undefined])).toBeNull();
  });

  it("Abteilung aus dem Stilprofil", () => {
    expect(departmentKey("Herrenmode")).toBe("men");
    expect(departmentKey("Damenmode")).toBe("women");
    expect(departmentKey("Damen- oder Herrenmode")).toBe("all");
    expect(departmentMatches("women", "men")).toBe(false);
    expect(departmentMatches("unisex", "men")).toBe(true);
    expect(departmentMatches(null, "women")).toBe(true);
    expect(departmentMatches("men", "all")).toBe(true);
  });

  it("nennt die Gründe für aussortierte Treffer", () => {
    expect(rejectedReasons({ unverifiable: 2, wrongDepartment: 1 })).toMatch(/^2 aus Shops.*1 aus der falschen Abteilung/);
    expect(rejectedReasons({})).toMatch(/^Such-/);
  });
});

describe("Produkte aus Kategorieseiten", () => {
  it("erkennt Produktadressen", async () => {
    const { looksLikeProductUrl } = await import("./product-page");
    expect(looksLikeProductUrl("https://www.bergzeit.de/p/salewa-herren-brenta-jacke/1080071/")).toBe(true);
    expect(looksLikeProductUrl("https://www.zalando.de/barbour-wachsjacke-olive-ba122t00b-n11.html")).toBe(true);
    expect(looksLikeProductUrl("https://shop.de/products/wachsjacke")).toBe(true);
    expect(looksLikeProductUrl("https://shop.de/herren/jacken/")).toBe(false);
    expect(looksLikeProductUrl("https://shop.de/impressum")).toBe(false);
  });

  it("liest Produktlinks aus ItemList und Links derselben Seite", async () => {
    const { listingProductUrls } = await import("./product-page");
    const ld = { "@type": "ItemList", itemListElement: [{ "@type": "ListItem", url: "/p/jacke-a/12345/" }, { "@type": "ListItem", item: { url: "https://www.shop.de/p/jacke-b/23456/" } }] };
    const html = `<script type="application/ld+json">${JSON.stringify(ld)}</script>
      <a href="/p/jacke-c/34567/">C</a><a href="/herren/jacken/">Kategorie</a><a href="https://fremd.de/p/x/12345/">fremd</a><a href="/p/jacke-a/12345/#top">doppelt</a>`;
    expect(listingProductUrls(html, "https://www.shop.de/herren/jacken/")).toEqual([
      "https://www.shop.de/p/jacke-a/12345/",
      "https://www.shop.de/p/jacke-b/23456/",
      "https://www.shop.de/p/jacke-c/34567/",
    ]);
  });

  it("Produktname muss zum gesuchten Teil passen (mit Synonymen), genauere Namen zählen mehr", async () => {
    const { nameMatchesPiece, nameScore, pieceKeywords } = await import("./product-page");
    const k = pieceKeywords("Wachsjacke mit Cordkragen", "Übergangsjacken");
    expect(nameMatchesPiece("Barbour Ashby Wax Jacket", k)).toBe(true);
    expect(nameMatchesPiece("Herren Brenta Jacke", k)).toBe(true);
    expect(nameMatchesPiece("Chino Slim Fit", k)).toBe(false);
    expect(nameScore("Wachsjacke Ashby", k)).toBeGreaterThan(nameScore("Herren Brenta Jacke", k));
    const boots = pieceKeywords("Schnürstiefel aus Glattleder");
    expect(nameMatchesPiece("Tom Tailor Schnürboots", boots)).toBe(true);
  });
});
