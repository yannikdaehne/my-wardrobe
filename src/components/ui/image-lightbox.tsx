"use client";

import { useEffect, useRef, useState } from "react";
import { Maximize2, X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Vollbild-Ansicht eines Bildes auf Basis des nativen <dialog> (Escape, Fokusfalle inklusive).
 * Klick auf den dunklen Hintergrund oder das Kreuz schließt.
 */
export function Lightbox({ src, alt, open, onClose }: { src: string; alt: string; open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current || (e.target as HTMLElement).dataset.backdrop) onClose();
      }}
      aria-label={alt}
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none bg-transparent p-0 backdrop:bg-black/85"
    >
      {open && (
        <div data-backdrop="1" className="fixed inset-0 flex items-center justify-center p-4 pt-14 md:p-12">
          {/* Größe direkt am Fenster begrenzen (nicht über max-h-full: Safari/Chrome lösen die Höhe des <dialog> unterschiedlich auf) */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={alt}
            className="block h-auto max-h-[calc(100dvh-5rem)] w-auto max-w-[calc(100vw-2rem)] rounded-sm object-contain shadow-[0_20px_60px_-20px_rgba(0,0,0,0.6)] md:max-h-[calc(100dvh-6rem)] md:max-w-[calc(100vw-6rem)]"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            autoFocus
            className="absolute top-3 right-3 flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/70"
          >
            <X aria-hidden className="h-5 w-5" />
          </button>
        </div>
      )}
    </dialog>
  );
}

/** Bild, das sich per Klick in der Vollbild-Ansicht vergrößert. */
export function ZoomableImage({ src, alt, className, imgClassName }: { src: string; alt: string; className?: string; imgClassName?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={`${alt} – vergrößern`} className={cn("group relative block w-full cursor-zoom-in", className)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} className={imgClassName} />
        <span aria-hidden className="absolute right-2 bottom-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/45 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
          <Maximize2 className="h-4 w-4" strokeWidth={1.5} />
        </span>
      </button>
      <Lightbox src={src} alt={alt} open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** Kleiner Vergrößern-Knopf, z. B. auf Kacheln, deren Klickfläche woanders hinführt. */
export function ZoomButton({ src, alt, className }: { src: string; alt: string; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`${alt} – vergrößern`}
        title="Vergrößern"
        className={cn("flex h-8 w-8 items-center justify-center rounded-full bg-black/45 text-white hover:bg-black/65", className)}
      >
        <Maximize2 aria-hidden className="h-4 w-4" strokeWidth={1.5} />
      </button>
      <Lightbox src={src} alt={alt} open={open} onClose={() => setOpen(false)} />
    </>
  );
}
