/**
 * Content-Security-Policy (Phase 6). Skripte nur mit Nonce (+ 'strict-dynamic' für von Next nachgeladene
 * Chunks), keine fremden Skriptquellen. Ausnahmen, jeweils begründet:
 * - img-src/connect-src *.supabase.co: signierte Bild-URLs aus dem privaten Speicher
 * - connect-src staticimgly.com + 'wasm-unsafe-eval' + worker blob: Hintergrundentfernung im Browser (@imgly, Modell vom CDN)
 * - style-src 'unsafe-inline': Style-Attribute (Diagramme, Farbmuster); Styles können keine Skripte ausführen
 * - 'unsafe-eval' nur im Entwicklungsmodus (React-Fehlerdiagnose)
 */
export function buildCsp(nonce: string, opts: { dev: boolean; supabaseUrl?: string | null }): string {
  let supabase = "https://*.supabase.co";
  try {
    if (opts.supabaseUrl) supabase = new URL(opts.supabaseUrl).origin;
  } catch {
    /* Standard behalten */
  }
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'wasm-unsafe-eval'${opts.dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' blob: data: ${supabase}`,
    "font-src 'self'",
    `connect-src 'self' ${supabase} https://staticimgly.com`,
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "media-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(opts.dev ? [] : ["upgrade-insecure-requests"]),
  ];
  return directives.join("; ");
}

/** Zufällige Nonce je Anfrage (Base64, 128 Bit). */
export function createNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}
