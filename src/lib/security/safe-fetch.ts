import "server-only";
import dns from "node:dns";
import type { LookupAddress } from "node:dns";
import ipaddr from "ipaddr.js";
import { Agent, fetch } from "undici";

/**
 * SSRF-geschützter Abruf externer URLs (Produktseiten, Produktbilder).
 *
 * - Nur http/https, Standard-Ports, keine Zugangsdaten in der URL
 * - Hostnamen werden beim Verbindungsaufbau aufgelöst und JEDE Adresse geprüft;
 *   private, Loopback-, Link-Local-, Metadaten- u. ä. Adressen werden blockiert.
 *   Da die Prüfung im Lookup des Verbindungsaufbaus erfolgt, ist DNS-Rebinding
 *   zwischen Prüfung und Verbindung ausgeschlossen.
 * - Weiterleitungen werden manuell verfolgt (max. 3) und jeweils erneut geprüft
 * - Zeitlimit, Größenlimit, erlaubte Content-Types
 * - Ehrlicher User-Agent; keine Umgehung von Zugriffsbeschränkungen
 */

export type SafeFetchErrorCode =
  | "invalid_url"
  | "blocked_host"
  | "timeout"
  | "too_large"
  | "blocked_by_site"
  | "not_found"
  | "bad_status"
  | "bad_content_type"
  | "too_many_redirects"
  | "network";

export class SafeFetchError extends Error {
  constructor(
    public code: SafeFetchErrorCode,
    message: string,
    public status?: number,
  ) {
    super(message);
    this.name = "SafeFetchError";
  }
}

export const USER_AGENT = "MyWardrobe/1.0 (persoenlicher Kleiderschrank-Import; einzelne, vom Nutzer ausgeloeste Abrufe)";

/** true nur für global routbare Unicast-Adressen. */
export function isPublicIp(address: string): boolean {
  if (!ipaddr.isValid(address)) return false;
  let ip = ipaddr.parse(address);
  if (ip.kind() === "ipv6" && (ip as ipaddr.IPv6).isIPv4MappedAddress()) {
    ip = (ip as ipaddr.IPv6).toIPv4Address();
  }
  return ip.range() === "unicast";
}

const BLOCKED_HOST_SUFFIXES = [".localhost", ".local", ".internal", ".lan", ".home.arpa", ".intranet"];

/** Prüft eine URL syntaktisch (ohne DNS). Wirft SafeFetchError bei Verstoß. */
export function assertSafeUrl(input: string | URL): URL {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new SafeFetchError("invalid_url", "Das ist keine gültige Internetadresse.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new SafeFetchError("invalid_url", "Nur http- und https-Adressen sind erlaubt.");
  }
  if (url.username || url.password) {
    throw new SafeFetchError("invalid_url", "Adressen mit Zugangsdaten sind nicht erlaubt.");
  }
  if (url.port && url.port !== "80" && url.port !== "443") {
    throw new SafeFetchError("blocked_host", "Diese Adresse ist nicht erlaubt.");
  }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (!host || host === "localhost" || BLOCKED_HOST_SUFFIXES.some((s) => host.endsWith(s)) || !host.includes(".") && !ipaddr.isValid(host)) {
    throw new SafeFetchError("blocked_host", "Diese Adresse ist nicht erlaubt.");
  }
  if (ipaddr.isValid(host) && !isPublicIp(host)) {
    throw new SafeFetchError("blocked_host", "Diese Adresse ist nicht erlaubt.");
  }
  // Numerische Sonderformen wie http://2130706433/ oder 0x7f.1 abweisen
  if (/^[0-9.]+$/.test(host) && !ipaddr.IPv4.isValidFourPartDecimal(host)) {
    throw new SafeFetchError("blocked_host", "Diese Adresse ist nicht erlaubt.");
  }
  if (/^0x/i.test(host) || /(^|\.)0x[0-9a-f]+/i.test(host)) {
    throw new SafeFetchError("blocked_host", "Diese Adresse ist nicht erlaubt.");
  }
  return url;
}

type LookupCallback = (err: NodeJS.ErrnoException | null, address: string | LookupAddress[], family?: number) => void;

function guardedLookup(hostname: string, options: dns.LookupOptions, callback: LookupCallback) {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, "");
    const list = addresses as LookupAddress[];
    if (!list.length || list.some((a) => !isPublicIp(a.address))) {
      const e = new Error(`Blocked address for ${hostname}`) as NodeJS.ErrnoException;
      e.code = "EBLOCKED";
      return callback(e, "");
    }
    if (options.all) return callback(null, list);
    return callback(null, list[0].address, list[0].family);
  });
}

const agent = new Agent({
  connect: { lookup: guardedLookup as never, timeout: 5_000 },
  headersTimeout: 8_000,
  bodyTimeout: 10_000,
  maxRedirections: 0,
} as ConstructorParameters<typeof Agent>[0]);

export type SafeFetchOptions = {
  maxBytes?: number;
  timeoutMs?: number;
  maxRedirects?: number;
  accept?: string;
  /** Erlaubte Content-Type-Präfixe, z. B. ["text/html", "application/xhtml+xml"] */
  allowedContentTypes?: string[];
};

export type SafeFetchResult = {
  url: string;
  status: number;
  contentType: string;
  body: Buffer;
};

function isBlockedError(err: unknown): boolean {
  let e: unknown = err;
  for (let i = 0; i < 4 && e; i++) {
    if ((e as NodeJS.ErrnoException).code === "EBLOCKED") return true;
    e = (e as { cause?: unknown }).cause;
  }
  return false;
}

export async function safeFetch(input: string, opts: SafeFetchOptions = {}): Promise<SafeFetchResult> {
  const { maxBytes = 3_000_000, timeoutMs = 10_000, maxRedirects = 3, accept = "*/*", allowedContentTypes } = opts;
  let url = assertSafeUrl(input);
  const signal = AbortSignal.timeout(timeoutMs);

  for (let hop = 0; hop <= maxRedirects; hop++) {
    let res;
    try {
      res = await fetch(url, {
        dispatcher: agent,
        redirect: "manual",
        signal,
        headers: { "user-agent": USER_AGENT, accept, "accept-language": "de-DE,de;q=0.9,en;q=0.6" },
      });
    } catch (err) {
      if (isBlockedError(err)) throw new SafeFetchError("blocked_host", "Diese Adresse ist nicht erlaubt.");
      if ((err as Error).name === "TimeoutError" || (err as Error).name === "AbortError") {
        throw new SafeFetchError("timeout", "Die Seite hat nicht rechtzeitig geantwortet.");
      }
      throw new SafeFetchError("network", "Die Seite konnte nicht abgerufen werden.");
    }

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      await res.body?.cancel();
      if (!location) throw new SafeFetchError("bad_status", "Ungültige Weiterleitung.", res.status);
      url = assertSafeUrl(new URL(location, url));
      continue;
    }

    if (!res.ok) {
      await res.body?.cancel();
      if ([401, 403, 429, 451].includes(res.status) || res.status === 503) {
        throw new SafeFetchError(
          "blocked_by_site",
          "Der Shop erlaubt keinen automatischen Abruf dieser Seite.",
          res.status,
        );
      }
      if (res.status === 404 || res.status === 410) {
        throw new SafeFetchError("not_found", "Die Seite wurde nicht gefunden.", res.status);
      }
      throw new SafeFetchError("bad_status", `Die Seite antwortete mit Status ${res.status}.`, res.status);
    }

    const contentType = (res.headers.get("content-type") ?? "").toLowerCase();
    if (allowedContentTypes && !allowedContentTypes.some((t) => contentType.startsWith(t))) {
      await res.body?.cancel();
      throw new SafeFetchError("bad_content_type", "Unerwarteter Inhaltstyp.");
    }
    const declared = Number(res.headers.get("content-length") ?? 0);
    if (declared > maxBytes) {
      await res.body?.cancel();
      throw new SafeFetchError("too_large", "Die Datei ist zu groß.");
    }

    const chunks: Buffer[] = [];
    let total = 0;
    try {
      for await (const chunk of res.body ?? []) {
        total += chunk.length;
        if (total > maxBytes) {
          throw new SafeFetchError("too_large", "Die Datei ist zu groß.");
        }
        chunks.push(Buffer.from(chunk));
      }
    } catch (err) {
      if (err instanceof SafeFetchError) throw err;
      throw new SafeFetchError("timeout", "Die Übertragung wurde abgebrochen.");
    }
    return { url: url.toString(), status: res.status, contentType, body: Buffer.concat(chunks) };
  }
  throw new SafeFetchError("too_many_redirects", "Zu viele Weiterleitungen.");
}
