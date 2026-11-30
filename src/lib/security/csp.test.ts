import { describe, expect, it } from "vitest";
import { buildCsp, createNonce } from "./csp";

describe("CSP", () => {
  it("erlaubt Skripte nur mit Nonce und ohne eval in Produktion", () => {
    const csp = buildCsp("abc", { dev: false, supabaseUrl: "https://xyz.supabase.co" });
    expect(csp).toContain("script-src 'self' 'nonce-abc' 'strict-dynamic' 'wasm-unsafe-eval'");
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).toContain("img-src 'self' blob: data: https://xyz.supabase.co");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("upgrade-insecure-requests");
  });
  it("Entwicklung: eval erlaubt, kein Upgrade auf HTTPS (Handy im WLAN)", () => {
    const csp = buildCsp("abc", { dev: true });
    expect(csp).toContain("'unsafe-eval'");
    expect(csp).not.toContain("upgrade-insecure-requests");
    expect(csp).toContain("https://*.supabase.co");
  });
  it("erzeugt unterschiedliche Nonces", () => {
    expect(createNonce()).not.toBe(createNonce());
    expect(createNonce()).toMatch(/^[A-Za-z0-9+/]{22}==$/);
  });
});
