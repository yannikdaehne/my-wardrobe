import { describe, expect, it } from "vitest";
import { isSeasonRelevant, seasonFocus, seasonOf } from "./season";

describe("Jahreszeit für Kaufideen", () => {
  it("bestimmt die aktuelle Saison", () => {
    expect(seasonOf(new Date(2026, 10, 30))).toBe("autumn");
    expect(seasonOf(new Date(2026, 0, 10))).toBe("winter");
    expect(seasonOf(new Date(2026, 6, 15))).toBe("summer");
  });

  it("nimmt die kommende Saison rund sieben Wochen vorher dazu", () => {
    const nov = seasonFocus(new Date(2026, 10, 30));
    expect(nov.current).toBe("autumn");
    expect(nov.upcoming?.season).toBe("winter");
    const jul = seasonFocus(new Date(2026, 6, 1));
    expect(jul.current).toBe("summer");
    expect(jul.upcoming).toBeNull();
    expect(jul.later).toContain("winter");
  });

  it("Winterkleidung ist im Juli nicht relevant, ganzjährige Teile schon", () => {
    const jul = seasonFocus(new Date(2026, 6, 1));
    expect(isSeasonRelevant(["winter"], jul)).toBe(false);
    expect(isSeasonRelevant(["summer"], jul)).toBe(true);
    expect(isSeasonRelevant([], jul)).toBe(true);
  });
});
