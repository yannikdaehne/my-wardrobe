/* My Wardrobe – Service Worker
 * Strategie:
 *  - Statische Build-Assets (/_next/static, Icons, Schriften): Cache-first (unveränderlich).
 *  - Seitennavigationen: Network-first; bei fehlender Verbindung zuletzt geladene
 *    Version der Seite, sonst die Offline-Seite.
 *  - API-Routen, Auth und Supabase werden NIE gecacht (private/aktuelle Daten).
 * Bei Änderungen an dieser Datei VERSION erhöhen.
 */
const VERSION = "v1";
const STATIC_CACHE = `mw-static-${VERSION}`;
const PAGE_CACHE = `mw-pages-${VERSION}`;
const OFFLINE_URL = "/offline";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll([OFFLINE_URL, "/icons/icon-192.png"]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.endsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function isStaticAsset(url) {
  return url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || /\.(?:woff2?|png|svg|ico)$/.test(url.pathname);
}

function isNeverCache(url) {
  return url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/") || url.pathname === "/login" || url.pathname === "/register";
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || isNeverCache(url)) return;

  if (isStaticAsset(url)) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response.ok) cache.put(request, response.clone());
        return response;
      }),
    );
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request);
          // Nur erfolgreiche, nicht umgeleitete Seiten offline vorhalten
          if (response.ok && !response.redirected) {
            const cache = await caches.open(PAGE_CACHE);
            cache.put(request, response.clone());
          }
          return response;
        } catch {
          const cached = await caches.match(request);
          return cached ?? (await caches.match(OFFLINE_URL));
        }
      })(),
    );
  }
});

// Beim Abmelden löscht die App zwischengespeicherte Seiten (privater Inhalt)
self.addEventListener("message", (event) => {
  if (event.data === "clear-private-cache") {
    event.waitUntil(caches.delete(PAGE_CACHE));
  }
});
