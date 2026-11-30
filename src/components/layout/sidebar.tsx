"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Plus } from "lucide-react";
import { desktopNav, isActivePath, isAvailable } from "@/lib/navigation";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { buttonClasses } from "@/components/ui/button";
import { Wordmark } from "./wordmark";

export function Sidebar({ email }: { email: string | null }) {
  const pathname = usePathname();

  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-surface lg:flex">
      <div className="px-7 pt-8 pb-8">
        <Wordmark />
      </div>

      <div className="px-5 pb-6">
        <Link href="/wardrobe/new" className={buttonClasses("primary", "md", "w-full")}>
          <Plus aria-hidden className="h-4 w-4" strokeWidth={1.5} />
          {t.nav.addItem}
        </Link>
      </div>

      <nav aria-label="Hauptnavigation" className="flex-1 overflow-y-auto px-3 scrollbar-none">
        <ul className="space-y-0.5">
          {desktopNav.map((item) => {
            const active = isActivePath(pathname, item.href);
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "group flex items-center gap-3 rounded-sm px-4 py-2.5 text-[13.5px] transition-colors",
                    active ? "bg-sunken font-medium text-ink" : "text-ink-soft hover:bg-sunken/60 hover:text-ink",
                  )}
                >
                  <Icon aria-hidden className={cn("h-4 w-4", active ? "text-ink" : "text-muted")} strokeWidth={1.5} />
                  <span className="flex-1">{item.label}</span>
                  {!isAvailable(item) && (
                    <span className="text-[10px] tracking-wide text-muted/80" title={`Verfügbar ab Phase ${item.phase}`}>
                      bald
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="border-t border-line px-7 py-5">
        <p className="truncate text-xs text-muted" title={email ?? undefined}>
          {email}
        </p>
      </div>
    </aside>
  );
}
