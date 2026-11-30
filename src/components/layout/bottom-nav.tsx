"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isActivePath, mobileNav } from "@/lib/navigation";
import { cn } from "@/lib/utils";

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Hauptnavigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/92 backdrop-blur-xl pb-safe lg:hidden"
    >
      <ul className="mx-auto grid h-16 max-w-lg grid-cols-5">
        {mobileNav.map((item) => {
          const active = isActivePath(pathname, item.href);
          const Icon = item.icon;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-full flex-col items-center justify-center gap-1 text-[10.5px] tracking-wide transition-colors active:opacity-60",
                  active ? "text-ink" : "text-muted",
                )}
              >
                <Icon aria-hidden className="h-[22px] w-[22px]" strokeWidth={active ? 1.75 : 1.35} />
                <span className={cn(active && "font-medium")}>{item.shortLabel ?? item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
