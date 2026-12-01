import { describe, expect, it } from "vitest";
import { isExpiredTemp, isUserFolder } from "./cleanup";

const U = "46b925a7-3392-488f-914b-4e6a25fa74e9";
const S = "b38e6444-3353-41e9-9145-46112b481212-71717969696868a8";
const now = new Date("2026-11-30T12:00:00Z");

describe("Aufräumen", () => {
  it("löscht nur alte Zwischendateien", () => {
    expect(isExpiredTemp(`${U}/staging/${S}/display-795x795.webp`, "2026-11-28T10:00:00Z", now)).toBe(true);
    expect(isExpiredTemp(`${U}/staging/${S}/display-795x795.webp`, "2026-11-30T08:00:00Z", now)).toBe(false);
    expect(isExpiredTemp(`${U}/generated/model-0d3c2f4e-1111-4222-8333-444455556666.jpg`, "2026-11-01T00:00:00Z", now)).toBe(true);
  });
  it("fasst gespeicherte Bilder nie an", () => {
    expect(isExpiredTemp(`${U}/items/x/abc-original.jpg`, "2020-01-01T00:00:00Z", now)).toBe(false);
    expect(isExpiredTemp(`${U}/wishlist/w/display-1x1.webp`, "2020-01-01T00:00:00Z", now)).toBe(false);
    expect(isExpiredTemp(`${U}/outfits/o/model.jpg`, "2020-01-01T00:00:00Z", now)).toBe(false);
    expect(isExpiredTemp(`${U}/staging/../items/x.jpg`, "2020-01-01T00:00:00Z", now)).toBe(false);
  });
  it("Shopping-Bilder erst nach 8 Tagen", () => {
    const f = `${U}/shopping/outfit-0d3c2f4e-1111-4222-8333-444455556666.jpg`;
    expect(isExpiredTemp(f, "2026-11-25T12:00:00Z", now)).toBe(false);
    expect(isExpiredTemp(f, "2026-11-21T12:00:00Z", now)).toBe(true);
    expect(isExpiredTemp(`${U}/shopping/anderes.jpg`, "2020-01-01T00:00:00Z", now)).toBe(false);
    expect(isExpiredTemp(`${U}/shopping/thumb-0d3c2f4e-1111-4222-8333-444455556666.jpg`, "2026-11-21T12:00:00Z", now)).toBe(true);
  });
  it("ohne Zeitstempel wird nichts gelöscht", () => {
    expect(isExpiredTemp(`${U}/staging/${S}/original-10x10.jpg`, null, now)).toBe(false);
  });
  it("erkennt Nutzerordner", () => {
    expect(isUserFolder(U)).toBe(true);
    expect(isUserFolder("public")).toBe(false);
  });
});
