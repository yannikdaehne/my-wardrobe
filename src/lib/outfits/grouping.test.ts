import { describe, expect, it } from "vitest";
import { groupByOccasion, NO_OCCASION_LABEL } from "./grouping";

describe("groupByOccasion", () => {
  it("gruppiert nach erstem Anlass, größte Gruppe zuerst, ohne Anlass am Ende", () => {
    const outfits = [
      { id: "1", occasions: ["Büro", "Meeting"] },
      { id: "2", occasions: [] },
      { id: "3", occasions: ["freizeit"] },
      { id: "4", occasions: [" büro "] },
      { id: "5" },
      { id: "6", occasions: ["Abendessen"] },
    ];
    const g = groupByOccasion(outfits);
    expect(g.map((x) => [x.label, x.items.map((o) => o.id)])).toEqual([
      ["Büro", ["1", "4"]],
      ["Abendessen", ["6"]],
      ["Freizeit", ["3"]],
      [NO_OCCASION_LABEL, ["2", "5"]],
    ]);
  });
  it("liefert keine leere „Ohne Anlass“-Gruppe", () => {
    expect(groupByOccasion([{ occasions: ["Sport"] }]).map((g) => g.label)).toEqual(["Sport"]);
    expect(groupByOccasion([])).toEqual([]);
  });
});
