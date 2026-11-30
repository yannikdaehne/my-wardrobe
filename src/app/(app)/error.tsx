"use client";

import { Button } from "@/components/ui/button";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className="mx-auto max-w-md py-20 text-center">
      <h1 className="font-display text-3xl font-medium">Etwas ist schiefgelaufen</h1>
      <p className="mt-3 text-[15px] leading-relaxed text-muted">
        Die Seite konnte nicht geladen werden. Bitte versuche es erneut. Besteht das Problem weiterhin, prüfe deine
        Internetverbindung.
      </p>
      {error.digest && <p className="mt-2 text-xs text-muted">Fehlercode: {error.digest}</p>}
      <Button className="mt-8" onClick={reset}>Erneut versuchen</Button>
    </div>
  );
}
