import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Badge({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border border-line px-2 py-0.5 text-[10px] font-medium tracking-[0.08em] text-muted uppercase",
        className,
      )}
      {...props}
    />
  );
}

/** Kennzeichnet Funktionen, die noch nicht verfügbar sind (keine Attrappen!). */
export function PhaseBadge({ phase }: { phase: number }) {
  return <Badge title={`Wird in Entwicklungsphase ${phase} umgesetzt`}>Phase {phase}</Badge>;
}
