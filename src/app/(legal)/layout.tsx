import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { t } from "@/lib/i18n";

/** Rahmen für Impressum und Datenschutz: öffentlich, ohne Anmeldung, schlicht lesbar. */
export default function LegalLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="min-h-dvh px-page pt-safe pb-safe">
      <div className="mx-auto max-w-2xl py-10 md:py-16">
        <Link href="/" className="mb-8 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
          <ArrowLeft aria-hidden className="h-4 w-4" strokeWidth={1.5} /> {t.app.name}
        </Link>
        <article className="legal space-y-4 text-[15px] leading-relaxed text-ink-soft">{children}</article>
        <nav aria-label="Rechtliches" className="mt-12 flex gap-5 border-t border-line pt-6 text-sm text-muted">
          <Link href="/impressum" className="hover:text-ink">Impressum</Link>
          <Link href="/datenschutz" className="hover:text-ink">Datenschutz</Link>
        </nav>
      </div>
    </div>
  );
}
