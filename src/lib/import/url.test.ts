import { describe, expect, it } from "vitest";
import { extractUrls, normalizeProductUrl } from "./url";

describe("normalizeProductUrl", () => {
  it("entfernt Tracking, Fragment, www und sortiert Parameter", () => {
    expect(normalizeProductUrl("https://www.Shop.example/p/123/?utm_source=a&color=navy&gclid=x&size=m#reviews")).toBe(
      "https://shop.example/p/123?color=navy&size=m",
    );
  });
  it("behandelt http und https gleich", () => {
    expect(normalizeProductUrl("http://shop.example/p")).toBe(normalizeProductUrl("https://shop.example/p/"));
  });
  it("lehnt Nicht-Web-URLs ab", () => {
    expect(normalizeProductUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeProductUrl("kein link")).toBeNull();
  });
});

describe("extractUrls", () => {
  it("findet mehrere Links in Freitext", () => {
    expect(extractUrls("a https://x.example/1, und https://y.example/2.\nhttps://x.example/1")).toEqual([
      "https://x.example/1",
      "https://y.example/2",
    ]);
  });
});
