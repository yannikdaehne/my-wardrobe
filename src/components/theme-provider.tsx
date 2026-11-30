"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";
import { config as zodConfig } from "zod";

// Zod prüft sonst per Function("") ob es Code erzeugen darf – die CSP verbietet das (Meldung im Browser).
// „jitless“ nutzt direkt den normalen Prüfweg; gleiches Ergebnis, keine CSP-Verletzung.
zodConfig({ jitless: true });
import type { ComponentProps } from "react";

export function ThemeProvider(props: ComponentProps<typeof NextThemesProvider>) {
  return <NextThemesProvider {...props} />;
}
