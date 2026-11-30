"use client";

import { useEffect, useRef, useState } from "react";
import { Bookmark, Check, Copy } from "lucide-react";
import { buildBookmarklet, getBrowserToken } from "@/lib/import/bookmarklet";
import { Button } from "@/components/ui/button";
import { randomId } from "@/lib/utils";

/**
 * Zeigt das Lesezeichen zum Ziehen in die Favoritenleiste. Der Code enthält die Adresse
 * dieser App und das persönliche Kennwort dieses Browsers. React blockiert `javascript:`-Links
 * im JSX, daher wird die Adresse direkt am Element gesetzt.
 */
export function BookmarkletSetup() {
  const link = useRef<HTMLAnchorElement>(null);
  const [code, setCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    const token = getBrowserToken(randomId);
    queueMicrotask(() => {
      setOrigin(window.location.origin);
      if (!token) setError("Der Browser erlaubt keinen lokalen Speicher (privates Fenster?). Bitte in einem normalen Fenster öffnen.");
      else setCode(buildBookmarklet(window.location.origin, token));
    });
  }, []);

  useEffect(() => {
    if (code && link.current) link.current.setAttribute("href", code);
  }, [code]);

  async function copy() {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setError("Kopieren nicht möglich – bitte den Knopf stattdessen in die Favoritenleiste ziehen.");
    }
  }

  return (
    <div className="space-y-10">
      <section className="rounded-(--radius-card) border border-line bg-surface p-6 md:p-8">
        <p className="eyebrow mb-4">Schritt 1 · Einrichten (einmalig)</p>
        <ol className="list-decimal space-y-3 pl-5 text-sm leading-relaxed text-ink-soft">
          <li>
            Favoritenleiste einblenden: in Safari <strong className="font-medium text-ink">Darstellung → Favoritenleiste einblenden</strong> (⇧⌘B), in Chrome{" "}
            <strong className="font-medium text-ink">Lesezeichen → Lesezeichenleiste einblenden</strong>.
          </li>
          <li>Diesen Knopf mit gedrückter Maustaste nach oben in die Favoritenleiste ziehen und loslassen:</li>
        </ol>
        <div className="my-6 flex flex-wrap items-center gap-4">
          {code ? (
            <a
              ref={link}
              onClick={(e) => {
                e.preventDefault();
                setError("Nicht klicken – den Knopf in die Favoritenleiste ziehen. Benutzt wird er später auf der Produktseite im Shop.");
              }}
              draggable
              className="inline-flex cursor-grab items-center gap-2 rounded-full border border-ink bg-ink px-5 py-2.5 text-sm text-canvas shadow-sm active:cursor-grabbing"
            >
              <Bookmark aria-hidden className="h-4 w-4" strokeWidth={1.5} />
              In My Wardrobe übernehmen
            </a>
          ) : (
            <span className="text-sm text-muted">Wird vorbereitet …</span>
          )}
          <Button variant="ghost" size="sm" onClick={copy} disabled={!code}>
            {copied ? <Check aria-hidden className="h-4 w-4" /> : <Copy aria-hidden className="h-4 w-4" strokeWidth={1.5} />}
            {copied ? "Kopiert" : "Code kopieren"}
          </Button>
        </div>
        {error && <p role="alert" className="mb-4 text-sm text-danger">{error}</p>}
        <details className="text-sm text-ink-soft">
          <summary className="cursor-pointer text-muted hover:text-ink">Ziehen klappt nicht?</summary>
          <ol className="mt-3 list-decimal space-y-2 pl-5 leading-relaxed">
            <li>Auf „Code kopieren“ klicken.</li>
            <li>Diese Seite als Lesezeichen in die Favoritenleiste legen (⌘D, Ort „Favoriten“).</li>
            <li>Das neue Lesezeichen mit der rechten Maustaste anklicken → <strong className="font-medium text-ink">Adresse bearbeiten</strong> bzw. „Bearbeiten“, den kopierten Code einfügen und als Namen „In My Wardrobe übernehmen“ wählen.</li>
          </ol>
        </details>
      </section>

      <section className="rounded-(--radius-card) border border-line bg-surface p-6 md:p-8">
        <p className="eyebrow mb-4">Schritt 2 · Benutzen</p>
        <ol className="list-decimal space-y-3 pl-5 text-sm leading-relaxed text-ink-soft">
          <li>Im Shop die Seite des einzelnen Teils öffnen und – falls nötig – Farbe bzw. Variante auswählen.</li>
          <li>In der Favoritenleiste auf <strong className="font-medium text-ink">In My Wardrobe übernehmen</strong> klicken.</li>
          <li>My Wardrobe öffnet sich in einem eigenen Tab und bereitet das Teil vor. Du prüfst die Angaben und speicherst selbst – automatisch gespeichert wird nichts.</li>
        </ol>
      </section>

      <section className="space-y-2 text-sm leading-relaxed text-muted">
        <p className="eyebrow mb-3">Gut zu wissen</p>
        <p>
          Das Lesezeichen ist an diese Adresse gebunden{origin ? ` (${origin})` : ""} und an diesen Browser. Läuft My Wardrobe später unter einer anderen Adresse oder
          nutzt du einen anderen Browser, richtest du es dort neu ein.
        </p>
        <p>
          Übergeben wird nur der Inhalt der Seite, die du gerade ansiehst – ohne Skripte, Formularfelder und Sicherheitsschlüssel; Shop-Anmeldung und Passwörter
          bleiben im Shop. Wie beim Link-Import kann der Seitentext für die KI-Analyse genutzt werden.
        </p>
        <p>Die Produktbilder lädt My Wardrobe anschließend selbst. Blockiert der Shop auch diese, bleibt das Teil ohne Bild und du kannst einen Screenshot ergänzen.</p>
        <p>Meldet Safari ein blockiertes Pop-up, erlaube Pop-ups für diesen Shop einmalig.</p>
      </section>
    </div>
  );
}
