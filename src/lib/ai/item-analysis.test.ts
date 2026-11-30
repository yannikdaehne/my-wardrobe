import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("./client", () => ({ generateStructured: vi.fn() }));
const { analysisToDraft, categoryCatalog, productToDraft } = await import("./item-analysis");

const tree = [
  {
    id: "p1", user_id: null, parent_id: null, slug: "bottoms", name: "Hosen", default_slot: "bottom", sort_order: 1, isCustom: false,
    children: [{ id: "s1", user_id: null, parent_id: "p1", slug: "chinos", name: "Chinos", default_slot: "bottom", sort_order: 1 }],
  },
];

const base = {
  is_clothing: true, name: "Slim-Fit-Chino", brand: "", model: "", category_ref: "c2", primary_color: "Beige" as const,
  color_shade: "", secondary_colors: ["Beige", "Weiß"], pattern: "Uni", materials: ["Baumwolle", "baumwolle"], fit: "Slim",
  cut: "", styles: ["smart_casual" as const], formality: 9, occasions: ["Büro"], seasons: ["spring" as const],
  temp_min_c: 25, temp_max_c: 10, description: "", care_instructions: "", combination_tips: [], notes_for_user: "",
  confidence: { name: "likely" as const, brand: "unknown" as const, category: "likely" as const, primary_color: "confirmed" as const, pattern: "unknown" as const, materials: "guess" as const, fit: "guess" as const, styles: "unknown" as const, formality: "unknown" as const, seasons: "unknown" as const, temperature: "unknown" as const },
};

describe("categoryCatalog / analysisToDraft", () => {
  it("bildet Kürzel auf echte IDs ab und bereinigt Werte", () => {
    const cat = categoryCatalog(tree);
    expect(cat.text).toBe("c1 = Hosen\nc2 = Hosen > Chinos");
    const d = analysisToDraft(base, cat);
    expect(d.fields.category_id).toBe("p1");
    expect(d.fields.subcategory_id).toBe("s1");
    expect(d.fields.secondary_colors).toEqual(["Weiß"]);
    expect(d.fields.formality).toBe(5);
    expect([d.fields.temp_min_c, d.fields.temp_max_c]).toEqual([10, 25]);
    expect(d.confidence).toEqual({ name: "likely", category: "likely", primary_color: "confirmed", materials: "guess", fit: "guess" });
    // Leere Texte bedeuten „unbekannt“ und werden zu null
    expect([d.fields.brand, d.fields.cut, d.fields.description, d.notes]).toEqual([null, null, null, null]);
  });

  it("ignoriert erfundene Kategorie-Kürzel", () => {
    const d = analysisToDraft({ ...base, category_ref: "c99" }, categoryCatalog(tree));
    expect(d.fields.category_id).toBeNull();
    expect(d.fields.subcategory_id).toBeNull();
  });
});

describe("productToDraft", () => {
  it("übernimmt nur vorhandene Produktdaten, ohne Vermutungen", () => {
    const d = productToDraft({
      sourceUrl: "https://s.example/p", canonicalUrl: null, retailer: "Shop", name: "Chino", brand: "Arket", model: null, sku: null,
      gtin: null, color: "Navy", material: null, size: null, category: null, description: null, price: 59, currency: "EUR",
      availability: null, images: [], sources: ["json-ld"],
    });
    expect(d.fields).toMatchObject({ name: "Chino", brand: "Arket", primary_color: "Navy", purchase_price: 59, product_url: "https://s.example/p" });
    expect(d.fields.styles).toEqual([]);
    expect(d.fields.seasons).toEqual([]);
    expect(d.aiUsed).toBe(false);
  });
});
