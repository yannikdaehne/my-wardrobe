import { describe, expect, it } from "vitest";
import { isHeic } from "./client-compress";

describe("HEIC-Erkennung (iPhone-Fotos)", () => {
  it("erkennt HEIC über Typ oder Dateiendung", () => {
    expect(isHeic(new File([], "IMG_0001.HEIC", { type: "" }))).toBe(true);
    expect(isHeic(new File([], "foto.jpg", { type: "image/heic" }))).toBe(true);
    expect(isHeic(new File([], "foto.heif", { type: "image/heif" }))).toBe(true);
    expect(isHeic(new File([], "foto.jpg", { type: "image/jpeg" }))).toBe(false);
  });
});
