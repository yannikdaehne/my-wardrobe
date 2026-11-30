"use client";

import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export type MenuItem = { label: string; onSelect: () => void; danger?: boolean; checked?: boolean; disabled?: boolean };

/** Einfaches, tastaturbedienbares Aktionsmenü. */
export function Menu({
  trigger,
  items,
  align = "end",
  label,
  className,
}: {
  trigger: React.ReactNode;
  items: MenuItem[];
  align?: "start" | "end";
  label: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    ref.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className={cn("relative", className)}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        aria-label={label}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((o) => !o);
        }}
        className="flex items-center justify-center"
      >
        {trigger}
      </button>
      {open && (
        <div
          id={id}
          role="menu"
          onKeyDown={(e) => {
            const els = [...(ref.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? [])];
            const i = els.indexOf(document.activeElement as HTMLButtonElement);
            if (e.key === "ArrowDown") {
              e.preventDefault();
              els[(i + 1) % els.length]?.focus();
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              els[(i - 1 + els.length) % els.length]?.focus();
            }
          }}
          className={cn(
            "absolute top-full z-30 mt-1 min-w-52 overflow-hidden rounded-sm border border-line bg-surface py-1 shadow-[0_12px_32px_-12px_rgba(0,0,0,0.3)]",
            align === "end" ? "right-0" : "left-0",
          )}
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setOpen(false);
                item.onSelect();
              }}
              className={cn(
                "flex w-full items-center justify-between gap-6 px-4 py-2 text-left text-[13.5px] hover:bg-sunken focus:bg-sunken focus:outline-none disabled:opacity-40",
                item.danger ? "text-danger" : "text-ink",
              )}
            >
              {item.label}
              {item.checked && <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-ink" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
