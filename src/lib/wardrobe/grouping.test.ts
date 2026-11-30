import { describe, expect, it } from "vitest";
import { groupItems } from "./grouping";

const cats = [{ id: "top", name: "Oberteile" }, { id: "pants", name: "Hosen" }];
const items = [
  { id: "1", category_id: "top" },
  { id: "2", category_id: "top" },
  { id: "3", category_id: "pants" },
  { id: "4", category_id: null },
];

describe("groupItems", () => {
  it("bildet je Kategorie eine Gruppe in Listenreihenfolge", () => {
    const g = groupItems(items, cats);
    expect(g.map((x) => [x.label, x.items.map((i) => i.id)])).toEqual([
      ["Oberteile", ["1", "2"]],
      ["Hosen", ["3"]],
      ["Ohne Kategorie", ["4"]],
    ]);
  });
  it("ohne Gruppierung eine Gruppe ohne Überschrift", () => {
    expect(groupItems(items, null)).toEqual([{ key: "all", label: null, items }]);
  });
  it("unbekannte Kategorie bekommt einen neutralen Namen", () => {
    expect(groupItems([{ id: "x", category_id: "weg" }], cats)[0].label).toBe("Weitere Kategorie");
  });
});
