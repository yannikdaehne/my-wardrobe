import { describe, expect, it } from "vitest";
import { buildBookmarklet, cleanImageHints, displayHost, isValidToken, MAX_IMAGE_HINTS, PAGE_MESSAGE_TYPE, parsePageMessage, pageImportRequestSchema } from "./bookmarklet";

const valid = {
  type: PAGE_MESSAGE_TYPE,
  v: 1,
  id: "abc123",
  token: "t".repeat(32),
  url: "https://shop.example/p/hemd",
  title: "Hemd",
  html: "<html><head><title>Hemd</title></head></html>",
  images: ["https://img.example/a.jpg"],
};

describe("parsePageMessage", () => {
  it("nimmt gültige Nachrichten an", () => {
    expect(parsePageMessage(valid)?.url).toBe(valid.url);
  });
  it("weist fremde oder kaputte Nachrichten ab", () => {
    expect(parsePageMessage(null)).toBeNull();
    expect(parsePageMessage("hallo")).toBeNull();
    expect(parsePageMessage({ ...valid, type: "other" })).toBeNull();
    expect(parsePageMessage({ ...valid, v: 2 })).toBeNull();
    expect(parsePageMessage({ ...valid, url: "javascript:alert(1)" })).toBeNull();
    expect(parsePageMessage({ ...valid, url: "file:///etc/passwd" })).toBeNull();
    expect(parsePageMessage({ ...valid, html: "" })).toBeNull();
    expect(parsePageMessage({ ...valid, html: "x".repeat(2_000_001) })).toBeNull();
  });
  it("bereinigt Bildhinweise und verzeiht kaputte Nebenfelder", () => {
    const m = parsePageMessage({ ...valid, title: 42, images: ["data:image/png;base64,xx", "https://a/1.jpg", "https://a/1.jpg", "ftp://x/y.jpg"] });
    expect(m?.title).toBe("");
    expect(m?.images).toEqual(["https://a/1.jpg"]);
    expect(parsePageMessage({ ...valid, images: "nope" })?.images).toEqual([]);
  });
});

describe("cleanImageHints", () => {
  it("begrenzt die Anzahl", () => {
    const list = Array.from({ length: 20 }, (_, i) => `https://img.example/${i}.jpg`);
    expect(cleanImageHints(list)).toHaveLength(MAX_IMAGE_HINTS);
  });
});

describe("pageImportRequestSchema", () => {
  it("verlangt http(s)-Adresse und HTML", () => {
    expect(pageImportRequestSchema.safeParse({ url: "https://a.de/x", html: "<p>x</p>" }).success).toBe(true);
    expect(pageImportRequestSchema.safeParse({ url: "http://localhost/x", html: "" }).success).toBe(false);
    expect(pageImportRequestSchema.safeParse({ url: "data:text/html,x", html: "<p>" }).success).toBe(false);
  });
});

describe("buildBookmarklet", () => {
  const token = "AbC_def-1234567890xyz";
  it("erzeugt einen javascript:-Link mit Adresse und Kennwort", () => {
    const code = buildBookmarklet("http://localhost:3000/wardrobe", token);
    expect(code.startsWith("javascript:")).toBe(true);
    const src = decodeURIComponent(code.slice("javascript:".length));
    expect(src).toContain('const A="http://localhost:3000"');
    expect(src).toContain(token);
    expect(src).toContain("/wardrobe/new?via=page");
    expect(src).not.toContain("\n");
    // Syntaktisch gültiges JavaScript
    expect(() => new Function(src)).not.toThrow();
  });
  it("lehnt unsichere Kennwörter ab", () => {
    expect(() => buildBookmarklet("http://localhost:3000", 'x"};alert(1);//xxxxxxxx')).toThrow();
    expect(isValidToken("kurz")).toBe(false);
    expect(isValidToken(token)).toBe(true);
  });
});

describe("displayHost", () => {
  it("zeigt den Shop ohne www", () => {
    expect(displayHost("https://www.zalando.de/p/x")).toBe("zalando.de");
    expect(displayHost("kaputt")).toBe("kaputt");
  });
});
