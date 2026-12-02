import Image from "next/image";
import Link from "next/link";
import { t } from "@/lib/i18n";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <section
        aria-hidden
        className="relative hidden overflow-hidden border-r border-line bg-sunken lg:flex lg:flex-col lg:justify-between lg:p-14"
      >
        <span className="font-display text-2xl font-medium tracking-tight">{t.app.name}</span>
        <div className="max-w-md">
          <p className="eyebrow mb-5">Persönlicher Kleiderschrank · KI-Stylist</p>
          <p className="font-display text-5xl leading-[1.05] font-normal text-ink">
            Weniger suchen.
            <br />
            Besser kombinieren.
          </p>
          <p className="mt-6 text-[15px] leading-relaxed text-muted">
            Erfasse deine Kleidung einmal – My Wardrobe kennt danach deinen gesamten Schrank und hilft beim
            Kombinieren, Planen und gezielten Ergänzen.
          </p>
        </div>
        <div className="grid grid-cols-3 gap-3">
          {[
            { src: "/landing/coat.jpg", cls: "" },
            { src: "/landing/w-dress.jpg", cls: "translate-y-6" },
            { src: "/landing/w-boots.jpg", cls: "" },
          ].map((b) => (
            <div key={b.src} className={`relative aspect-[3/4] overflow-hidden rounded-sm border border-line bg-sunken ${b.cls}`}>
              <Image src={b.src} alt="" fill sizes="12vw" className="object-cover" />
            </div>
          ))}
        </div>
      </section>
      <section className="flex flex-col justify-center px-page py-12 pt-safe pb-safe">
        <div className="mx-auto w-full max-w-sm">
          {children}
          <nav aria-label="Rechtliches" className="mt-10 flex justify-center gap-5 text-xs text-muted">
            <Link href="/impressum" className="hover:text-ink">Impressum</Link>
            <Link href="/datenschutz" className="hover:text-ink">Datenschutz</Link>
          </nav>
        </div>
      </section>
    </div>
  );
}
