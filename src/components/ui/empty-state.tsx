import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-(--radius-card) border border-dashed border-line-strong px-6 py-12 text-center",
        className,
      )}
    >
      {Icon && <Icon aria-hidden className="mb-4 h-6 w-6 text-taupe" strokeWidth={1.25} />}
      <p className="font-display text-xl text-ink">{title}</p>
      {description && <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted">{description}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
