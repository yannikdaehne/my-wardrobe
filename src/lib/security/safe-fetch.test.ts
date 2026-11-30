import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { assertSafeUrl, isPublicIp, safeFetch, SafeFetchError } = await import("./safe-fetch");

describe("isPublicIp", () => {
  it.each([
    ["8.8.8.8", true],
    ["2a00:1450:4001:82a::200e", true],
    ["127.0.0.1", false],
    ["10.0.0.5", false],
    ["172.16.3.1", false],
    ["192.168.1.1", false],
    ["169.254.169.254", false],
    ["100.64.0.1", false],
    ["0.0.0.0", false],
    ["::1", false],
    ["fd00::1", false],
    ["fe80::1", false],
    ["::ffff:127.0.0.1", false],
    ["::ffff:8.8.8.8", true],
    ["kein-ip", false],
  ])("%s → %s", (ip, expected) => {
    expect(isPublicIp(ip)).toBe(expected);
  });
});

describe("assertSafeUrl", () => {
  it.each([
    "file:///etc/passwd",
    "ftp://example.com/x",
    "http://localhost/",
    "http://127.0.0.1/",
    "http://2130706433/",
    "http://0x7f.0.0.1/",
    "http://[::1]/",
    "http://169.254.169.254/latest/meta-data/",
    "http://user:pass@example.com/",
    "http://example.com:8080/",
    "http://printer.local/",
    "http://intranet/",
    "http://metadata.google.internal/",
  ])("blockiert %s", (u) => {
    expect(() => assertSafeUrl(u)).toThrow(SafeFetchError);
  });

  it("erlaubt normale Shop-URLs", () => {
    expect(assertSafeUrl("https://www.example.com/p/1?x=2").hostname).toBe("www.example.com");
  });
});

describe("safeFetch", () => {
  let port = 0;
  const server = createServer((_req, res) => res.end("geheim"));
  beforeAll(async () => {
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
    port = (server.address() as AddressInfo).port;
  });
  afterAll(() => new Promise<void>((r) => server.close(() => r())));

  it("verweigert Hostnamen, die auf Loopback auflösen (DNS-Prüfung beim Verbindungsaufbau)", async () => {
    // localtest.me ist ein öffentlicher DNS-Name, der auf 127.0.0.1 zeigt. Ohne DNS-Zugriff schlägt der
    // Abruf ebenfalls fehl – in beiden Fällen darf der lokale Server nie erreicht werden.
    const err = await safeFetch(`http://localtest.me/`).catch((e) => e);
    expect(err).toBeInstanceOf(SafeFetchError);
    expect(["blocked_host", "network"]).toContain(err.code);
  });

  it("verweigert direkte Zugriffe auf den lokalen Server", async () => {
    await expect(safeFetch(`http://127.0.0.1:${port}/`)).rejects.toMatchObject({ code: "blocked_host" });
  });
});
