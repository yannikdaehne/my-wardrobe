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
