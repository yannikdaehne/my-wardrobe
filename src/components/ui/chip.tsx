"use client";

import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** Auswählbarer Chip (Mehrfachauswahl, Filter). */
export function Chip({
  selected,
  className,
  swatch,
  ...props
}: ComponentProps<"button"> & { selected?: boolean; swatch?: string }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cn(
        "inline-flex h-8 items-center gap-2 rounded-full border px-3 text-[13px] transition-colors",
        selected ? "border-ink bg-ink text-on-ink" : "border-line bg-surface text-ink-soft hover:border-line-strong hover:text-ink",
        className,
      )}
      {...props}
    >
      {swatch && <span aria-hidden className="h-3 w-3 shrink-0 rounded-full border border-black/10" style={{ background: swatch }} />}
      {props.children}
    </button>
  );
}
