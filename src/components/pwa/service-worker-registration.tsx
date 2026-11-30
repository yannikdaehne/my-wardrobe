"use client";

import { useEffect } from "react";

/** Registriert den Service Worker (nur im Produktionsbuild, um Dev-Caching zu vermeiden). */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
      // Ohne Service Worker funktioniert die App weiterhin – nur ohne Offline-Modus.
    });
  }, []);
  return null;
}
