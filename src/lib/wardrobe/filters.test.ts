import { describe, expect, it } from "vitest";
import { activeFilterCount, applyFilters, type FilterableQuery, parseFilters, sanitizeSearchTerm, serializeFilters } from "./filters";

class Recorder implements FilterableQuery<Recorder> {
  calls: string[] = [];
  private rec(name: string, ...args: unknown[]) {
    this.calls.push(`${name}(${args.map((a) => JSON.stringify(a)).join(",")})`);
    return this;
  }
  eq(c: string, v: unknown) { return this.rec("eq", c, v); }
  neq(c: string, v: unknown) { return this.rec("neq", c, v); }
  in(c: string, v: readonly unknown[]) { return this.rec("in", c, v); }
  overlaps(c: string, v: string[]) { return this.rec("overlaps", c, v); }
  gte(c: string, v: unknown) { return this.rec("gte", c, v); }
  lte(c: string, v: unknown) { return this.rec("lte", c, v); }
  or(f: string) { return this.rec("or", f); }
  order(c: string, o?: object) { return this.rec("order", c, o); }
}

describe("parseFilters", () => {
  it("liest Mehrfachwerte und ignoriert ungültige Werte", () => {
    const sp = new URLSearchParams("color=Navy&color=Beige&season=winter&season=monsun&sort=bogus&temp=8&category=kein-uuid");
    const f = parseFilters(sp);
    expect(f.color).toEqual(["Navy", "Beige"]);
    expect(f.season).toEqual([]);
    expect(f.sort).toBe("category");
    expect(f.temp).toBe(8);
    expect(f.category).toBeUndefined();
  });

  it("ist umkehrbar über serializeFilters", () => {
    const f = parseFilters({ brand: ["COS", "Arket"], favorite: "1", sort: "most_worn", q: "chino" });
    const again = parseFilters(serializeFilters(f));
    expect(again).toEqual(f);
    expect(activeFilterCount(f)).toBe(2);
  });
});

describe("applyFilters", () => {
  it("blendet Archiviertes standardmäßig aus und sortiert nach Kategorie", () => {
    const r = applyFilters(new Recorder(), parseFilters({}));
    expect(r.calls[0]).toBe('neq("status","archived")');
    expect(r.calls.slice(1, 4)).toEqual([
      'order("sort_cat(sort_order)",{"ascending":true,"nullsFirst":false})',
      'order("category_id",{"ascending":true,"nullsFirst":false})',
      'order("sort_sub(sort_order)",{"ascending":true,"nullsFirst":false})',
    ]);
  });

  it("sortiert auf Wunsch nach Neuheit", () => {
    const r = applyFilters(new Recorder(), parseFilters({ sort: "newest" }));
    expect(r.calls).toEqual(['neq("status","archived")', 'order("created_at",{"ascending":false})']);
  });

  it("kombiniert mehrere Filter", () => {
    const r = applyFilters(
      new Recorder(),
      parseFilters({ material: "Wolle", status: ["laundry"], temp: "5", priceMax: "100", sort: "least_worn" }),
    );
    expect(r.calls).toContain('overlaps("materials",["Wolle"])');
    expect(r.calls).toContain('in("status",["laundry"])');
    expect(r.calls).toContain('or("temp_min_c.is.null,temp_min_c.lte.5")');
    expect(r.calls).toContain('lte("purchase_price",100)');
    expect(r.calls.at(-2)).toContain('order("wear_count"');
  });

  it("entschärft Suchbegriffe für PostgREST", () => {
    expect(sanitizeSearchTerm('jeans),status.eq.archived,"x')).toBe("jeans status eq archived x");
    const r = applyFilters(new Recorder(), parseFilters({ q: "Levi's 501" }));
    expect(r.calls[0]).toContain('search_vector.wfts(german).\\"Levi\'s 501\\"');
  });
});
