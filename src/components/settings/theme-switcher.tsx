"use client";

import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { updateThemePreference } from "@/app/(app)/settings/actions";
import { cn } from "@/lib/utils";

const options = [
  { value: "system", label: "System", icon: Monitor },
  { value: "light", label: "Hell", icon: Sun },
  { value: "dark", label: "Dunkel", icon: Moon },
] as const;

const subscribe = () => () => {};

export function ThemeSwitcher() {
  const { theme, setTheme } = useTheme();
  // Erst nach dem Hydrieren ist das gewählte Theme bekannt
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);

  return (
    <div role="radiogroup" aria-label="Designmodus" className="inline-grid grid-cols-3 rounded-sm border border-line bg-sunken p-1">
      {options.map((o) => {
        const active = mounted && theme === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => {
              setTheme(o.value);
              void updateThemePreference(o.value);
            }}
            className={cn(
              "flex items-center justify-center gap-2 rounded-[3px] px-4 py-2 text-sm transition-colors",
              active ? "bg-surface text-ink shadow-[0_1px_2px_rgba(0,0,0,0.06)]" : "text-muted hover:text-ink",
            )}
          >
            <o.icon aria-hidden className="h-4 w-4" strokeWidth={1.35} />
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
