import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      className={cn(
        "min-h-24 w-full rounded-sm border border-line bg-surface px-3 py-2.5 text-[15px] leading-relaxed text-ink placeholder:text-muted/70 focus:border-ink focus:outline-none",
        className,
      )}
      {...props}
    />
  );
}
