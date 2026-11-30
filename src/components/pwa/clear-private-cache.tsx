"use client";

import { useEffect } from "react";

/** Entfernt offline vorgehaltene private Seiten (z. B. nach dem Abmelden). */
export function ClearPrivateCache() {
  useEffect(() => {
    navigator.serviceWorker?.controller?.postMessage("clear-private-cache");
  }, []);
  return null;
}
