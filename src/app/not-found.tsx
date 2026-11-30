import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-[70dvh] items-center justify-center px-page">
      <div className="max-w-sm text-center">
        <p className="eyebrow mb-3">404</p>
        <h1 className="font-display text-3xl font-medium">Nicht gefunden</h1>
        <p className="mt-3 text-[15px] text-muted">Diese Seite oder dieser Eintrag existiert nicht (mehr).</p>
        <Link href="/" className={buttonClasses("primary", "md", "mt-8")}>Zur Übersicht</Link>
      </div>
    </div>
  );
}
