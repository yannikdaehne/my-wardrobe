"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Modaler Dialog auf Basis des nativen <dialog>-Elements (Fokusfalle, Escape,
 * Barrierefreiheit inklusive). Variante "sheet": mobil als Bottom-Sheet, ab md rechts.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  variant = "center",
  size = "md",
  className,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  variant?: "center" | "sheet";
  /** Breite des mittigen Dialogs: "md" (Standard) oder "xl" für Auswahl-Raster */
  size?: "md" | "xl";
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const panel = (
    <div
      className={cn(
        "flex flex-col border border-line bg-surface shadow-[0_20px_60px_-20px_rgba(0,0,0,0.35)]",
        // Mittig direkt am Bildschirm ausgerichtet (fixed + translate) – unabhängig davon, wie der
        // Browser das <dialog>-Element selbst dimensioniert (Safari weicht hier von Chrome ab).
        variant === "center"
          ? cn(
              "fixed top-1/2 left-1/2 max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 rounded-md",
              size === "xl" ? "h-[calc(100dvh-2rem)] max-w-4xl" : "max-w-lg",
            )
          : "h-full rounded-t-xl md:rounded-none",
      )}
    >
      <div className="flex items-start justify-between gap-4 border-b border-line px-6 pt-5 pb-4">
        <div>
          <h2 id="dialog-title" className="font-display text-2xl font-medium">
            {title}
          </h2>
          {description && <p className="mt-1 text-sm text-muted">{description}</p>}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Schließen"
          className="-mr-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted hover:bg-sunken hover:text-ink"
        >
          <X aria-hidden className="h-4 w-4" />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
      {footer && <div className="flex justify-end gap-2 border-t border-line px-6 py-4 pb-safe">{footer}</div>}
    </div>
  );

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      aria-labelledby="dialog-title"
      className={cn(
        // Kein backdrop-filter auf ::backdrop (Safari verdeckt sonst den Dialog). Abdunkeln genügt.
        "max-h-none max-w-none overflow-visible bg-transparent p-0 text-ink backdrop:bg-black/45",
        // Mittig: Der Dialog füllt das Fenster unsichtbar aus (Klick daneben schließt), das Panel ist
        // selbst am Bildschirm zentriert. Bewusst ohne height: fit-content/100 % (Safari: Höhe 0) und
        // ohne zustandsabhängige Selektoren wie open: (wendet Safari nicht an).
        variant === "center" && "fixed inset-0 m-0 h-dvh w-screen",
        variant === "sheet" &&
          "fixed inset-x-0 top-auto bottom-0 m-0 h-[min(88dvh,52rem)] w-full md:inset-y-0 md:right-0 md:left-auto md:h-dvh md:w-[26rem]",
        className,
      )}
    >
      {open && panel}
    </dialog>
  );
}

/** Bestätigungsdialog für unumkehrbare Aktionen (Löschen). */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel,
  pending,
  danger = true,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel: string;
  pending?: boolean;
  danger?: boolean;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <button type="button" onClick={onClose} className="h-10 rounded-sm px-4 text-sm text-ink hover:bg-sunken">
            Abbrechen
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={pending}
            className={cn(
              "h-10 rounded-sm px-4 text-sm font-medium disabled:opacity-50",
              danger ? "bg-danger text-on-ink" : "bg-ink text-on-ink",
            )}
          >
            {pending ? "Bitte warten …" : confirmLabel}
          </button>
        </>
      }
    >
      <p className="text-[15px] leading-relaxed text-ink-soft">{description}</p>
    </Dialog>
  );
}
