"use client";

import { useEffect, useRef, useState } from "react";
import { ACK_MESSAGE_TYPE, type PageMessage, parsePageMessage, readBrowserToken } from "@/lib/import/bookmarklet";

export type ReceivedPage = Pick<PageMessage, "url" | "title" | "html" | "images"> & {
  /** true, wenn die Nachricht das Kennwort dieses Browsers trägt (also vom eigenen Lesezeichen stammt) */
  trusted: boolean;
};

export type ReceiverState = "off" | "waiting" | "received" | "timeout";

const WAIT_MS = 25_000;

/**
 * Nimmt Seiten vom Lesezeichen „In My Wardrobe übernehmen“ entgegen (postMessage).
 * Lauscht, solange „Kleidungsstück hinzufügen“ offen ist; mit `?via=page` (vom Lesezeichen geöffnet)
 * zeigt die Seite zusätzlich an, dass sie auf die Übergabe wartet. Jede Nachricht wird geprüft,
 * bestätigt und – auch wenn das Lesezeichen sie mehrfach sendet – nur einmal weitergegeben.
 */
export function usePageReceiver(onPage: (page: ReceivedPage) => void): ReceiverState {
  const [state, setState] = useState<ReceiverState>("off");
  const seen = useRef(new Set<string>());
  const handler = useRef(onPage);
  useEffect(() => {
    handler.current = onPage;
  }, [onPage]);

  useEffect(() => {
    let received = false;
    const show = (s: ReceiverState) => setState(s);
    let timer: number | undefined;
    if (new URLSearchParams(window.location.search).get("via") === "page") {
      // Parameter entfernen, damit ein Neuladen nicht erneut wartet
      window.history.replaceState(null, "", window.location.pathname);
      queueMicrotask(() => show("waiting"));
      timer = window.setTimeout(() => !received && show("timeout"), WAIT_MS);
    }

    function onMessage(e: MessageEvent) {
      if (e.origin === window.location.origin) return;
      const msg = parsePageMessage(e.data);
      if (!msg) return;
      // Bestätigung an genau den sendenden Tab (und nur an dessen Herkunft)
      try {
        (e.source as Window | null)?.postMessage({ type: ACK_MESSAGE_TYPE, id: msg.id }, e.origin);
      } catch {
        /* Tab bereits geschlossen */
      }
      if (seen.current.has(msg.id)) return;
      seen.current.add(msg.id);
      received = true;
      show("received");
      const token = readBrowserToken();
      handler.current({ url: msg.url, title: msg.title, html: msg.html, images: msg.images, trusted: token !== null && msg.token === token });
    }

    window.addEventListener("message", onMessage);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("message", onMessage);
    };
  }, []);

  return state;
}
