import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  CalendarDays,
  Camera,
  ChartNoAxesColumn,
  LayoutGrid,
  Lock,
  type LucideIcon,
  MessageCircle,
  ShoppingBag,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { t } from "@/lib/i18n";

export const metadata: Metadata = {
  title: { absolute: "My Wardrobe – dein Kleiderschrank mit KI-Stylist" },
  description:
    "Erfasse deine Kleidung einmal – My Wardrobe schlägt passende Outfits vor, plant nach Wetter und Anlass und zeigt gezielt, was deinem Schrank noch fehlt.",
};

type Feature = { icon: LucideIcon; title: string; text: string };

const FEATURES: Feature[] = [
  {
    icon: Camera,
    title: "Schrank in Minuten erfassen",
    text: "Foto machen oder Produktlink einfügen – die KI erkennt Art, Farbe und Material, der Hintergrund wird freigestellt.",
  },
  {
    icon: Sparkles,
    title: "Outfits aus deinen Teilen",
    text: "Vorschläge für Anlass, Wetter und Stil – auf Wunsch als Bild an einem Model, das dir ähnelt.",
  },
  {
    icon: MessageCircle,
    title: "KI-Stylist im Gespräch",
    text: "Frag, was zum Abendessen, zum Vorstellungsgespräch oder in den Koffer passt – die Antworten beziehen sich auf deinen Schrank.",
  },
  {
    icon: LayoutGrid,
    title: "Capsule Wardrobe",
    text: "Eine stimmige Auswahl je Saison aus dem, was du hast – und eine kurze Liste, was wirklich noch fehlt.",
  },
  {
    icon: ShoppingBag,
    title: "Gezielt ergänzen statt spontan kaufen",
    text: "Passende Teile finden, lieferbar in deiner Größe, und vor dem Kauf prüfen, ob sich ein Teil lohnt.",
  },
  {
    icon: CalendarDays,
    title: "Planen: Kalender, Reisen, Wäsche",
    text: "Outfits für die Woche planen, Packlisten für Reisen, und sehen, was gerade in der Wäsche ist.",
  },
  {
    icon: ChartNoAxesColumn,
    title: "Was du wirklich trägst",
    text: "Statistiken zu Tragehäufigkeit und Kosten pro Tragen – und welche Teile seit Monaten im Schrank hängen.",
  },
  {
    icon: Smartphone,
    title: "Am Laptop und auf dem iPhone",
    text: "Eine App für beide: im Browser am Rechner oder als App auf dem Home-Bildschirm des iPhones.",
  },
];

const STEPS = [
  { n: "1", title: "Stilprofil anlegen", text: "Ein paar Fragen zu Stil, Farben, Alltag und Größen – alles freiwillig." },
  { n: "2", title: "Kleidung erfassen", text: "Teil für Teil per Foto oder Link. Die KI füllt die Angaben vor, du bestätigst." },
  { n: "3", title: "Kombinieren und planen", text: "Outfits, Stylist, Capsule und Shopping-Assistent arbeiten mit deinem Schrank." },
];

/** Öffentliche Startseite für nicht angemeldete Besucher (unter / und /info). */
export default function InfoPage() {
  return (
    <div className="min-h-dvh pt-safe pb-safe">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-page py-6">
        <span className="font-display text-2xl font-medium tracking-tight text-ink">{t.app.name}</span>
        <nav aria-label="Konto" className="flex items-center gap-2">
          <ButtonLink href="/login" variant="ghost">
            Anmelden
          </ButtonLink>
          <ButtonLink href="/register" className="hidden sm:inline-flex">
            Konto erstellen
          </ButtonLink>
        </nav>
      </header>

      <main>
        {/* Einstieg */}
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-page pt-10 pb-20 md:pt-16 lg:grid-cols-[1.15fr_1fr] lg:gap-16 lg:pb-28">
          <div>
            <p className="eyebrow mb-5">Persönlicher Kleiderschrank · KI-Stylist</p>
            <h1 className="font-display text-5xl leading-[1.04] font-normal text-ink md:text-6xl">
              Weniger suchen.
              <br />
              Besser kombinieren.
            </h1>
            <p className="mt-6 max-w-xl text-[17px] leading-relaxed text-muted">
              Erfasse deine Kleidung einmal – My Wardrobe kennt danach deinen ganzen Schrank, schlägt Outfits vor, plant
              nach Wetter und Anlass und zeigt gezielt, was dir wirklich noch fehlt.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <ButtonLink href="/register" size="lg">
                Konto erstellen
              </ButtonLink>
              <ButtonLink href="/login" size="lg" variant="secondary">
                Anmelden
              </ButtonLink>
            </div>
          </div>
          <OutfitBoard />
        </section>

        {/* Funktionen */}
        <section aria-labelledby="features" className="border-t border-line bg-surface">
          <div className="mx-auto max-w-6xl px-page py-20 lg:py-24">
            <p className="eyebrow mb-3">Funktionen</p>
            <h2 id="features" className="max-w-2xl font-display text-4xl leading-tight text-ink">
              Alles, was du über deinen Schrank wissen willst – an einem Ort.
            </h2>
            <ul className="mt-12 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
              {FEATURES.map((f) => (
                <li key={f.title}>
                  <f.icon aria-hidden className="h-5 w-5 text-taupe" strokeWidth={1.5} />
                  <h3 className="mt-4 text-[15px] font-medium text-ink">{f.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{f.text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Ablauf */}
        <section aria-labelledby="steps" className="mx-auto max-w-6xl px-page py-20 lg:py-24">
          <p className="eyebrow mb-3">So funktioniert es</p>
          <h2 id="steps" className="font-display text-4xl leading-tight text-ink">In drei Schritten startklar</h2>
          <ol className="mt-12 grid gap-px overflow-hidden rounded-(--radius-card) border border-line bg-line md:grid-cols-3">
            {STEPS.map((s) => (
              <li key={s.n} className="bg-canvas p-7">
                <span className="font-display text-4xl text-taupe">{s.n}</span>
                <h3 className="mt-3 text-[15px] font-medium text-ink">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Vertrauen */}
        <section aria-labelledby="trust" className="border-t border-line bg-surface">
          <div className="mx-auto grid max-w-6xl gap-10 px-page py-20 lg:grid-cols-[1fr_1.4fr] lg:py-24">
            <div>
              <Lock aria-hidden className="h-5 w-5 text-taupe" strokeWidth={1.5} />
              <h2 id="trust" className="mt-4 font-display text-4xl leading-tight text-ink">
                Privat und ehrlich
              </h2>
            </div>
            <ul className="space-y-5 text-[15px] leading-relaxed text-ink-soft">
              <li>
                <strong className="font-medium text-ink">Deine Fotos gehören dir.</strong> Sie liegen in einem privaten
                Speicher in der EU und sind nur für dich sichtbar. Keine Werbe- oder Analyse-Tracker.
              </li>
              <li>
                <strong className="font-medium text-ink">Keine erfundenen Angaben.</strong> Die KI schlägt nur Teile aus
                deinem Schrank vor. Produktvorschläge werden geprüft: erreichbar, lieferbar, in deiner Größe.
              </li>
              <li>
                <strong className="font-medium text-ink">Transparente Partnerlinks.</strong> Manche Produktlinks sind
                Partnerlinks und als solche gekennzeichnet – kaufst du darüber, erhalten wir ggf. eine Provision. Der
                Preis ändert sich für dich nicht, und die Auswahl richtet sich nach deinem Wunsch, nicht nach der Provision.
              </li>
              <li>
                <strong className="font-medium text-ink">Deine Daten, deine Entscheidung.</strong> Vollständiger Export
                jederzeit, Konto samt allen Fotos jederzeit selbst löschbar.
              </li>
            </ul>
          </div>
        </section>

        {/* Abschluss */}
        <section className="mx-auto max-w-6xl px-page py-20 text-center lg:py-24">
          <h2 className="font-display text-4xl leading-tight text-ink md:text-5xl">Dein Schrank. Durchdacht kombiniert.</h2>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <ButtonLink href="/register" size="lg">
              Konto erstellen
            </ButtonLink>
            <ButtonLink href="/login" size="lg" variant="secondary">
              Anmelden
            </ButtonLink>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-page py-8 text-sm text-muted">
          <span>{t.app.name}</span>
          <nav aria-label="Rechtliches" className="flex gap-5">
            <Link href="/impressum" className="hover:text-ink">
              Impressum
            </Link>
            <Link href="/datenschutz" className="hover:text-ink">
              Datenschutz
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}

const BOARD = [
  { src: "/landing/coat.jpg", alt: "Mantel aus Wolle in Camel", cls: "col-span-2 row-span-2" },
  { src: "/landing/knit.jpg", alt: "Zopfstrickpullover in Creme", cls: "aspect-square" },
  { src: "/landing/boots.jpg", alt: "Chelsea Boots aus Wildleder", cls: "aspect-square" },
  { src: "/landing/chinos.jpg", alt: "Chino in Navy", cls: "aspect-[4/3]" },
  { src: "/landing/belt.jpg", alt: "Ledergürtel in Cognac", cls: "aspect-[4/3]" },
  { src: "/landing/shirt.jpg", alt: "Weißes Oxfordhemd", cls: "aspect-[4/3]" },
];

/** Beispiel-Outfit als Board (Bilder KI-erzeugt, keine echten Produkte oder Nutzerdaten). */
function OutfitBoard() {
  return (
    <figure className="relative mx-auto w-full max-w-md lg:max-w-none">
      <div className="rounded-(--radius-card) border border-line bg-surface p-5 shadow-[0_30px_60px_-40px_rgb(0_0_0/0.35)]">
        <div className="mb-4 flex items-center justify-between">
          <span className="eyebrow">Outfit · Herbst</span>
          <span className="text-xs text-muted">6 Teile</span>
        </div>
        <div className="grid grid-cols-3 gap-3">
          {BOARD.map((b, i) => (
            <div key={b.src} className={`${b.cls} relative overflow-hidden rounded-sm border border-line bg-sunken`}>
              <Image src={b.src} alt={b.alt} fill priority={i === 0} sizes={i === 0 ? "(min-width: 1024px) 30vw, 60vw" : "(min-width: 1024px) 15vw, 30vw"} className="object-cover" />
            </div>
          ))}
        </div>
        <figcaption className="mt-5">
          <span className="block font-display text-xl text-ink">Klassisch für kühle Tage</span>
          <span className="mt-1 block text-sm text-muted">Mantel, Strick und Chino – kombiniert aus dem, was schon im Schrank hängt.</span>
        </figcaption>
      </div>
      <div className="absolute -bottom-6 -left-6 hidden w-40 rounded-(--radius-card) border border-line bg-canvas p-3 sm:block">
        <span className="eyebrow">Wetter heute</span>
        <span className="mt-2 block font-display text-3xl text-ink">12°</span>
        <span className="mt-1 block text-xs text-muted">Bewölkt · Mantel passt</span>
      </div>
    </figure>
  );
}
