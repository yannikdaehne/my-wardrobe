import Link from "next/link";
import { cn } from "@/lib/utils";

export function Wordmark({ className }: { className?: string }) {
  return (
    <Link href="/" className={cn("group inline-flex items-baseline gap-1.5 text-ink", className)} aria-label="My Wardrobe – Startseite">
      <span className="font-display text-[22px] leading-none font-medium tracking-tight">My Wardrobe</span>
    </Link>
  );
}
