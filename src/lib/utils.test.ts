import { afterEach, describe, expect, it, vi } from "vitest";
import { randomId } from "./utils";

describe("randomId", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("funktioniert auch ohne crypto.randomUUID (Handy über http://192.168.…)", () => {
    vi.stubGlobal("crypto", { getRandomValues: (a: Uint8Array) => a.fill(7) });
    expect(randomId()).toBe("07".repeat(16));
  });

  it("liefert eindeutige IDs", () => {
    const ids = new Set(Array.from({ length: 100 }, () => randomId()));
    expect(ids.size).toBe(100);
  });
});
