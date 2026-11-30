import { WifiOff } from "lucide-react";

export const metadata = { title: "Offline" };

export default function OfflinePage() {
  return (
    <div className="flex min-h-dvh items-center justify-center px-page pt-safe pb-safe">
      <div className="max-w-sm text-center">
        <WifiOff aria-hidden className="mx-auto mb-6 h-7 w-7 text-taupe" strokeWidth={1} />
        <h1 className="font-display text-3xl font-medium">Keine Verbindung</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-muted">
          Bereits geöffnete Seiten stehen weiterhin zur Verfügung. Änderungen und KI-Funktionen sind erst wieder mit
          Internetverbindung möglich.
        </p>
      </div>
    </div>
  );
}
