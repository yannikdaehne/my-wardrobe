import { describe, expect, it } from "vitest";
import { cleanWish, fitToBudget, mainProduct, rankChecked, outfitPlanSchema, outfitPriceRange, type OutfitPlan, type OutfitPieceResult, validatePlan } from "./outfit-shop";

const piece = (type: string, color = "Navy", label = type, maxPrice: number | null = null) => ({ type, label, color, details: "", why: "", searchHint: "", maxPrice });
const plan = (...pieces: ReturnType<typeof piece>[]): OutfitPlan => ({ title: "Look", idea: "Idee", pieces });

describe("Outfit zum Teil – Prüfung des Plans", () => {
  it("akzeptiert ein ergänzendes Outfit", () => {
    expect(validatePlan(plan(piece("chinos", "Sand"), piece("loafers", "Braun"), piece("belts", "Braun")), ["mid_layer"], [])).toBeNull();
  });

  it("lehnt Teile im Bereich des Ankers und doppelte Bereiche ab", () => {
    expect(validatePlan(plan(piece("knitwear"), piece("chinos")), ["mid_layer"], [])).toMatch(/ersetzt das gewählte Teil/);
    expect(validatePlan(plan(piece("chinos"), piece("jeans")), ["mid_layer"], [])).toMatch(/selben Bereich/);
    // Mehrere Accessoires und „Sonstiges“ sind erlaubt
    expect(validatePlan(plan(piece("scarves"), piece("beanies"), piece("other"), piece("other")), ["outerwear"], [])).toBeNull();
  });

  it("Sakko und Mantel zusammen sind erlaubt, zwei Mäntel nicht", () => {
    expect(validatePlan(plan(piece("sport_coats"), piece("wool_coats"), piece("trousers"), piece("turtlenecks"), piece("chelsea_boots")), [], [])).toBeNull();
    expect(validatePlan(plan(piece("wool_coats"), piece("trench_coats"), piece("trousers")), ["top"], [])).toMatch(/selben Bereich/);
    expect(validatePlan(plan(piece("blazers"), piece("trousers")), ["outerwear"], [])).toBeNull();
  });

  it("mehrere gewählte Teile: deren Bereiche sind belegt", () => {
    expect(validatePlan(plan(piece("loafers"), piece("belts")), ["top", "bottom"], [])).toBeNull();
    expect(validatePlan(plan(piece("chinos"), piece("belts")), ["top", "bottom"], [])).toMatch(/ersetzt/);
  });

  it("Budget: jedes Teil mit Grenze, Summe im Budget", () => {
    const ok = plan(piece("chinos", "Sand", "Chino", 90), piece("loafers", "Braun", "Loafer", 150));
    expect(validatePlan(ok, ["top"], [], 250)).toBeNull();
    expect(validatePlan(ok, ["top"], [], 200)).toMatch(/Budget ist 200/);
    expect(validatePlan(plan(piece("chinos"), piece("loafers", "Braun", "Loafer", 100)), ["top"], [], 300)).toMatch(/Preisobergrenze/);
  });

  it("ganz neues Outfit ohne gewählte Teile muss vollständig sein", () => {
    expect(validatePlan(plan(piece("shirts"), piece("chinos"), piece("loafers")), [], [])).toBeNull();
    expect(validatePlan(plan(piece("suits"), piece("oxfords")), [], [])).toBeNull();
    expect(validatePlan(plan(piece("shirts"), piece("chinos")), [], [])).toMatch(/vollständig|Schuhe/);
  });

  it("lehnt unbeliebte Farben ab", () => {
    expect(validatePlan(plan(piece("chinos", "Hellgrau"), piece("loafers", "Braun")), ["top"], ["grau"])).toMatch(/unbeliebten Farben/);
  });

  it("Schema erlaubt nur bekannte Arten und 1–6 Teile", () => {
    expect(outfitPlanSchema.safeParse(plan(piece("chinos"), piece("loafers"))).success).toBe(true);
    expect(outfitPlanSchema.safeParse(plan(piece("chinos"))).success).toBe(true);
    expect(outfitPlanSchema.safeParse(plan()).success).toBe(false);
    expect(outfitPlanSchema.safeParse(plan(piece("raumanzug"), piece("loafers"))).success).toBe(false);
  });
});

describe("Preis des Outfits", () => {
  const prod = (price: number | null) => ({ name: "x", brand: null, url: `https://a.de/${price}`, retailer: "a", price, currency: "EUR", reason: "", host: "a.de" });
  const res = (...prices: (number | null)[][]): OutfitPieceResult[] => prices.map((ps) => ({ ...piece("chinos"), products: ps.map(prod) }));

  it("summiert je Teil den günstigsten bekannten Preis", () => {
    expect(outfitPriceRange(res([80, 60], [120]))).toEqual({ min: 180, complete: true });
  });

  it("wertet unbekannte Preise nicht als 0", () => {
    expect(outfitPriceRange(res([50], [null]))).toEqual({ min: 50, complete: false });
    expect(outfitPriceRange(res([null], []))).toBeNull();
  });
});

describe("Preisgrenze je Teil", () => {
  it("entfernt zu teure Treffer, behält unbekannte Preise hinten", () => {
    const list = [{ price: null }, { price: 200 }, { price: 95 }, { price: 108 }];
    expect(fitToBudget(list, 100)).toEqual([{ price: 95 }, { price: 108 }, { price: null }]);
    expect(fitToBudget(list, null)).toBe(list);
  });
});

describe("Beschreibung des Outfits", () => {
  it("säubert Freitext und kürzt ihn", () => {
    expect(cleanWish("  Hochzeit im\nSommer <draußen>  ")).toBe("Hochzeit im Sommer draußen");
    expect(cleanWish("   ")).toBeNull();
    expect(cleanWish("x".repeat(400))).toHaveLength(300);
  });
});

describe("Hauptprodukt je Teil", () => {
  it("bevorzugt das Produkt im Bild, sonst das erste", () => {
    const l = [{ url: "a" }, { url: "b" }];
    expect(mainProduct(l, "b")).toEqual({ url: "b" });
    expect(mainProduct(l, null)).toEqual({ url: "a" });
    expect(mainProduct([], "x")).toBeNull();
  });
});

describe("Geprüfte Treffer", () => {
  it("zeigt nur Bestätigtes (nicht Prüfbares fällt weg) und stellt die gewünschte Größe nach vorn", () => {
    const l = [
      { url: "a", stock: "unknown" as const },
      { url: "b", stock: "sold_out" as const },
      { url: "c", stock: "available" as const },
      { url: "d", stock: "size_available" as const },
      { url: "e", stock: "size_unavailable" as const },
      { url: "f", stock: "gone" as const },
    ];
    const r = rankChecked(l);
    expect(r.kept.map((x) => x.url)).toEqual(["d", "c"]);
    expect(r.rejected).toBe(4);
    expect(r.unverifiable).toBe(1);
  });

  it("zeigt denselben Artikel unter anderer Adresse nur einmal", () => {
    const l = [
      { url: "https://tom-tailor.de/a", name: "Cord Chino braun", stock: "available" as const },
      { url: "https://tom-tailor.at/a", name: "Cord  Chino Braun", stock: "available" as const },
      { url: "https://tom-tailor.de/b", name: "Cord Chino schwarz", stock: "available" as const },
    ];
    expect(rankChecked(l, 5).kept.map((x) => x.url)).toEqual(["https://tom-tailor.de/a", "https://tom-tailor.de/b"]);
  });

  it("verwirft Artikel der falschen Abteilung, Unisex und Unbekanntes bleiben", () => {
    const l = [
      { url: "w", stock: "available" as const, gender: "women" as const },
      { url: "m", stock: "available" as const, gender: "men" as const },
      { url: "u", stock: "available" as const, gender: "unisex" as const },
      { url: "n", stock: "available" as const, gender: null },
    ];
    const men = rankChecked(l, 5, { department: "men" });
    expect(men.kept.map((x) => x.url)).toEqual(["m", "u", "n"]);
    expect(men.wrongDepartment).toBe(1);
    expect(rankChecked(l, 5, { department: "women" }).kept.map((x) => x.url)).toEqual(["w", "u", "n"]);
    expect(rankChecked(l, 5, { department: "all" }).kept).toHaveLength(4);
  });

  it("verwirft Trend-Schlagwort-Shops und stellt Schlagwort-Angebote nach hinten", () => {
    const l = [
      { url: "https://wearoldmoney.com/p/1", name: "Sailing Loafer", stock: "size_available" as const },
      { url: "https://shop-a.de/p/2", name: "Old Money Klassische Loafers", stock: "size_available" as const },
      { url: "https://zalando.de/p/3", name: "Wildleder-Loafer braun", stock: "size_available" as const },
    ];
    const r = rankChecked(l, 5);
    expect(r.kept.map((x) => x.url)).toEqual(["https://zalando.de/p/3", "https://shop-a.de/p/2"]);
    expect(r.rejected).toBe(1);
  });
});

describe("Kein Vorschlag ohne Kauflink", () => {
  it("Nachsuche: genaue Art, sonst allgemeiner Bereich; Beschreibung mit Farbe und Details", async () => {
    const { fallbackTypeKey, fallbackWish } = await import("./outfit-shop");
    expect(fallbackTypeKey({ type: "chelsea_boots" })).toBe("chelsea_boots");
    expect(fallbackTypeKey({ type: "other" })).toBe("slot:accessory");
    expect(fallbackWish({ label: "Chelsea Boots aus Wildleder", color: "Dunkelbraun", details: "Gummisohle" })).toBe("Chelsea Boots aus Wildleder in Dunkelbraun. Gummisohle");
    expect(fallbackWish({ label: "Dunkelbraune Boots", color: "Dunkelbraun", details: "" })).toBe("Dunkelbraune Boots");
  });

  it("Teile ohne Produkt fallen aus dem Outfit", async () => {
    const { keepPiecesWithProducts } = await import("./outfit-shop");
    const r = keepPiecesWithProducts([
      { label: "Chino", products: [{ url: "a" }] },
      { label: "Wachsjacke", products: [] },
    ]);
    expect(r.kept.map((p) => p.label)).toEqual(["Chino"]);
    expect(r.dropped).toEqual(["Wachsjacke"]);
  });
});
