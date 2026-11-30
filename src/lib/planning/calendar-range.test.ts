import { describe, expect, it } from "vitest";
import { calendarRange, startOfWeek, stepAnchor } from "./calendar-range";

describe("calendarRange", () => {
  it("Woche beginnt am Montag", () => {
    expect(startOfWeek("2026-11-28")).toBe("2026-11-23"); // Samstag → Montag
    expect(startOfWeek("2026-11-23")).toBe("2026-11-23");
    expect(calendarRange("2026-11-28", "week").days).toHaveLength(7);
  });
  it("Monatsansicht deckt ganze Wochen ab", () => {
    const r = calendarRange("2026-11-15", "month");
    expect(r.from).toBe("2026-10-26");
    expect(r.to).toBe("2026-12-06");
    expect(r.days.length % 7).toBe(0);
    expect(r.days).toContain("2026-11-30");
  });
  it("blättert über Jahresgrenzen", () => {
    expect(stepAnchor("2026-12-10", "month", 1)).toBe("2027-01-01");
    expect(stepAnchor("2026-01-10", "month", -1)).toBe("2025-12-01");
    expect(stepAnchor("2026-11-28", "week", 1)).toBe("2026-11-30");
  });
});
