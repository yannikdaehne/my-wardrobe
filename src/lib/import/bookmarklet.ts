import { z } from "zod";

/**
 * Lesezeichen „In My Wardrobe übernehmen“.
 *
 * Ablauf: Das Lesezeichen läuft auf der Shopseite im Browser des Nutzers, nimmt den bereits
 * geladenen Seiteninhalt (ohne Skripte/Styles, JSON-LD bleibt erhalten), öffnet
 * „Kleidungsstück hinzufügen“ und übergibt den Inhalt per postMessage – Tab zu Tab, ohne
 * Umweg über einen fremden Server. Die App nimmt nur Nachrichten an, die das persönliche
 * Kennwort aus diesem Browser tragen; alles andere muss der Nutzer erst bestätigen.
 * Reine Logik ohne Server-Abhängigkeiten, unit-getestet.
 */

export const PAGE_MESSAGE_TYPE = "mywardrobe-import";
export const ACK_MESSAGE_TYPE = "mywardrobe-ack";
export const PAGE_PROTOCOL_VERSION = 1;
/** Fenstername, damit wiederholte Klicks denselben Tab verwenden */
export const RECEIVER_WINDOW = "mywardrobe-import";
export const RECEIVER_PATH = "/wardrobe/new?via=page";
/** Höchstlänge des übergebenen HTML (Zeichen). Ohne Skripte/Styles sind Produktseiten meist deutlich kleiner. */
export const MAX_PAGE_HTML = 2_000_000;
export const MAX_IMAGE_HINTS = 6;
export const TOKEN_STORAGE_KEY = "mw-bookmarklet-token";

const httpUrl = z
  .string()
  .max(2048)
  .refine((v) => {
    try {
      const u = new URL(v);
      return u.protocol === "https:" || u.protocol === "http:";
    } catch {
      return false;
    }
  }, "Ungültige Adresse");

/** Was das Lesezeichen an die App schickt (fremde Daten – nur geprüft verwenden). */
export const pageMessageSchema = z.object({
  type: z.literal(PAGE_MESSAGE_TYPE),
  v: z.literal(PAGE_PROTOCOL_VERSION),
  /** Zufallskennung je Klick, damit wiederholt gesendete Nachrichten nur einmal zählen */
  id: z.string().min(1).max(40),
  token: z.string().max(100),
  url: httpUrl,
  title: z.string().max(500).catch(""),
  html: z.string().min(1).max(MAX_PAGE_HTML),
  /** Auf der Seite sichtbare große Bilder (für Seiten ohne strukturierte Bilddaten) */
  images: z.array(z.string()).max(50).catch([]),
});
export type PageMessage = z.infer<typeof pageMessageSchema>;

/** Was der Client an /api/import/page sendet. */
export const pageImportRequestSchema = z.object({
  url: httpUrl,
  html: z.string().min(1).max(MAX_PAGE_HTML),
  images: z.array(z.string().max(2048)).max(MAX_IMAGE_HINTS).default([]),
  purpose: z.enum(["wardrobe", "shopping"]).default("wardrobe"),
});
export type PageImportRequest = z.infer<typeof pageImportRequestSchema>;

/** Nur http(s)-Bildadressen, ohne Dubletten, höchstens MAX_IMAGE_HINTS. */
export function cleanImageHints(list: readonly string[]): string[] {
  const out: string[] = [];
  for (const raw of list) {
    if (typeof raw !== "string" || raw.length > 2048) continue;
    const ok = httpUrl.safeParse(raw);
    if (!ok.success || out.includes(raw)) continue;
    out.push(raw);
    if (out.length >= MAX_IMAGE_HINTS) break;
  }
  return out;
}

/** Prüft eine eingehende Nachricht; liefert null, wenn sie nicht vom Lesezeichen stammt oder ungültig ist. */
export function parsePageMessage(data: unknown): PageMessage | null {
  const r = pageMessageSchema.safeParse(data);
  return r.success ? { ...r.data, images: cleanImageHints(r.data.images) } : null;
}

/** Hostname für die Anzeige („zalando.de“). */
export function displayHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** Kennwort nur aus unbedenklichen Zeichen, damit es gefahrlos im Lesezeichen-Code stehen kann. */
export function isValidToken(token: string): boolean {
  return /^[A-Za-z0-9_-]{16,64}$/.test(token);
}

/**
 * Erzeugt den Code des Lesezeichens. `origin` ist die Adresse der App (z. B. http://localhost:3000),
 * `token` das persönliche Kennwort dieses Browsers.
 */
export function buildBookmarklet(origin: string, token: string): string {
  const o = new URL(origin).origin;
  if (!isValidToken(token)) throw new Error("Ungültiges Kennwort");
  const A = JSON.stringify(o);
  const T = JSON.stringify(token);
  const src = `(()=>{
const A=${A},T=${T};
if(location.origin===A){alert("Öffne zuerst die Produktseite im Shop und klicke dort auf das Lesezeichen.");return}
const d=document.documentElement.cloneNode(true);
d.querySelectorAll('script:not([type="application/ld+json"]),style,svg,noscript,iframe,template,input,textarea,select,link[rel="stylesheet"],link[rel="preload"],meta[name*="csrf" i],meta[name*="token" i]').forEach(e=>e.remove());
let h=d.outerHTML;if(h.length>${MAX_PAGE_HTML})h=h.slice(0,${MAX_PAGE_HTML});
const im=[...document.images].filter(i=>i.naturalWidth>=300&&i.naturalHeight>=300&&/^https?:/.test(i.currentSrc||i.src)).map(i=>{const r=i.getBoundingClientRect();return[r.width*r.height,i.currentSrc||i.src]}).sort((a,b)=>b[0]-a[0]).slice(0,${MAX_IMAGE_HINTS}).map(x=>x[1]);
const p={type:${JSON.stringify(PAGE_MESSAGE_TYPE)},v:${PAGE_PROTOCOL_VERSION},id:Date.now().toString(36)+Math.random().toString(36).slice(2,8),token:T,url:location.href,title:document.title.slice(0,500),html:h,images:im};
const U=A+${JSON.stringify(RECEIVER_PATH)};
const w=window.open("",${JSON.stringify(RECEIVER_WINDOW)});
if(!w){alert("My Wardrobe konnte nicht geöffnet werden. Bitte Pop-ups für diese Seite erlauben und erneut klicken.");return}
let fresh=false;try{if(w.location.href==="about:blank"){w.location.href=U;fresh=true}}catch(e){}try{w.focus()}catch(e){}
let n=0,ok=false;
const f=e=>{if(e.origin===A&&e.data&&e.data.type===${JSON.stringify(ACK_MESSAGE_TYPE)}&&e.data.id===p.id){ok=true;removeEventListener("message",f)}};
addEventListener("message",f);
const t=setInterval(()=>{if(ok){clearInterval(t);return}n++;if(!fresh&&n===6){fresh=true;try{w.location.href=U}catch(e){}}if(n>60||w.closed){clearInterval(t);removeEventListener("message",f);if(!ok)alert("Die Seite konnte nicht an My Wardrobe übergeben werden. Bist du dort angemeldet? Sonst lade stattdessen einen Screenshot hoch.");return}try{w.postMessage(p,A)}catch(e){}},500);
})()`;
  return "javascript:" + encodeURIComponent(src.replace(/\n/g, ""));
}

/** Persönliches Kennwort dieses Browsers (nur im Browser aufrufen). Wird bei Bedarf angelegt. */
export function getBrowserToken(create: () => string): string | null {
  try {
    let token = window.localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!token || !isValidToken(token)) {
      token = create().replace(/[^A-Za-z0-9_-]/g, "").slice(0, 64);
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    }
    return token;
  } catch {
    return null;
  }
}

/** Gespeichertes Kennwort lesen, ohne eines anzulegen. */
export function readBrowserToken(): string | null {
  try {
    const token = window.localStorage.getItem(TOKEN_STORAGE_KEY);
    return token && isValidToken(token) ? token : null;
  } catch {
    return null;
  }
}
