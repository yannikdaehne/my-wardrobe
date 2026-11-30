import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CalendarDays, CloudSun, Layers, MessageCircle, Plus, Shirt, ShoppingBag, Sparkles } from "lucide-react";
import { ItemCard } from "@/components/wardrobe/item-card";
import { OutfitTile } from "@/components/outfits/outfit-tile";
import { Card, SectionHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PhaseBadge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { requireUser } from "@/lib/auth";
import { getDashboardData } from "@/lib/db/dashboard";
import { getDailyView } from "@/lib/db/planning";
import { dressHint, weatherLabel } from "@/lib/weather/weather";
import { DailyOutfit } from "@/components/planning/daily-outfit";
import { WeatherIcon } from "@/components/planning/weather-icon";
import { formatDate, greeting } from "@/lib/domain/format";
import { createClient } from "@/lib/supabase/server";
import { t } from "@/lib/i18n";
import { isAvailable } from "@/lib/navigation";

export const metadata: Metadata = { title: t.nav.overview };

export default async function DashboardPage() {
  await requireUser();
  const supabase = await createClient();
  const [data, { data: profile }, daily] = await Promise.all([
    getDashboardData(),
    supabase.from("user_profiles").select("display_name").maybeSingle(),
    getDailyView(),
  ]);
  const name = profile?.display_name?.split(" ")[0];
  const isEmpty = data.counts.items === 0;

  return (
    <div className="space-y-14 md:space-y-20">
      {/* Begrüßung */}
      <header>
        <p className="eyebrow mb-2">{formatDate(new Date())}</p>
        <h1 className="font-display text-4xl leading-[1.05] font-medium tracking-tight md:text-6xl">
          {greeting()}
          {name ? `, ${name}` : ""}.
        </h1>
        <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-muted">
          {isEmpty
            ? "Dein digitaler Kleiderschrank ist noch leer. Beginne mit deinen Lieblingsteilen – per Foto, Bild oder Produktlink."
            : `${data.counts.items} Kleidungsstücke, ${data.counts.outfits} gespeicherte Outfits.`}
        </p>
      </header>

      {/* Schnellzugriff */}
      <section aria-label="Schnellzugriff" className="grid grid-cols-1 gap-px overflow-hidden rounded-(--radius-card) border border-line bg-line sm:grid-cols-3">
        {[
          { href: "/wardrobe/new", icon: Plus, title: t.nav.addItem, text: "Foto, Bild oder Produktlink", phase: 2 },
          { href: "/generator", icon: Sparkles, title: t.nav.generator, text: "Outfits aus deinem Schrank", phase: 3 },
          { href: "/stylist", icon: MessageCircle, title: t.nav.stylist, text: "Frag deinen Modeberater", phase: 3 },
        ].map((a) => (
          <Link key={a.href} href={a.href} className="group flex items-center gap-4 bg-surface p-5 transition-colors hover:bg-sunken/60 md:p-6">
            <a.icon aria-hidden className="h-5 w-5 shrink-0 text-taupe" strokeWidth={1.25} />
            <span className="flex-1">
              <span className="flex items-center gap-2 text-[14px] font-medium text-ink">
                {a.title} {!isAvailable(a) && <PhaseBadge phase={a.phase} />}
              </span>
              <span className="mt-0.5 block text-xs text-muted">{a.text}</span>
            </span>
            <ArrowRight aria-hidden className="h-4 w-4 text-muted transition-transform group-hover:translate-x-0.5" strokeWidth={1.25} />
          </Link>
        ))}
      </section>

      {/* Outfit des Tages & Wetter */}
      <section className="grid gap-6 md:grid-cols-[1.4fr_1fr]">
        <Card className="p-6 md:p-8">
          <p className="eyebrow mb-5">Outfit des Tages</p>
          <DailyOutfit view={daily} />
        </Card>
        <Card className="p-6 md:p-8">
          <p className="eyebrow mb-5">Wetter{daily.weather.status === "ok" ? ` · ${daily.weather.forecast.location}` : ""}</p>
          {daily.weather.status === "ok" && daily.today ? (
            <div>
              <div className="flex items-center gap-4">
                <WeatherIcon code={daily.weather.forecast.current?.code ?? daily.today.code} className="h-9 w-9" />
                <div>
                  <p className="font-display text-4xl text-ink tabular-nums">
                    {daily.weather.forecast.current ? `${daily.weather.forecast.current.temperature} °C` : `${daily.today.tempMax} °C`}
                  </p>
                  <p className="text-sm text-muted">
                    {weatherLabel(daily.today.code)} · {daily.today.tempMin}–{daily.today.tempMax} °C
                    {daily.today.precipProbability != null ? ` · Regen ${daily.today.precipProbability} %` : ""}
                  </p>
                </div>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-ink-soft">{dressHint(daily.today)}</p>
              <ul className="mt-5 grid grid-cols-5 gap-1 text-center text-xs text-muted">
                {daily.weather.forecast.days.slice(1, 6).map((d) => (
                  <li key={d.date} className="flex flex-col items-center gap-1">
                    <span>{new Date(`${d.date}T12:00:00`).toLocaleDateString("de-DE", { weekday: "short" })}</span>
                    <WeatherIcon code={d.code} className="h-4 w-4" />
                    <span className="tabular-nums text-ink-soft">{d.tempMax}°</span>
                    <span className="tabular-nums">{d.tempMin}°</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="flex items-start gap-3">
              <CloudSun aria-hidden className="h-6 w-6 shrink-0 text-taupe" strokeWidth={1} />
              <p className="text-sm leading-relaxed text-muted">
                {daily.weather.status === "no_location" ? (
                  <>Hinterlege deinen Ort in den <Link href="/settings#location" className="text-ink underline underline-offset-4">Einstellungen</Link> – dann berücksichtigen Vorschläge Temperatur und Regen.</>
                ) : daily.weather.status === "disabled" ? (
                  <>Das Wetter ist in den <Link href="/settings#location" className="text-ink underline underline-offset-4">Einstellungen</Link> ausgeschaltet.</>
                ) : daily.weather.status === "error" ? (
                  daily.weather.message
                ) : (
                  "Für heute liegt keine Vorhersage vor."
                )}
              </p>
            </div>
          )}
        </Card>
      </section>

      {data.counts.laundry > 0 && (
        <Link href="/laundry" className="-mt-8 flex items-center justify-between gap-3 rounded-(--radius-card) border border-line bg-surface px-5 py-3 text-sm text-ink-soft hover:bg-sunken/60 md:-mt-12">
          <span>
            {data.counts.laundry} Teil{data.counts.laundry === 1 ? " ist" : "e sind"} in der Wäsche oder Reinigung und für Vorschläge gesperrt.
          </span>
          <span className="text-ink">Wäsche →</span>
        </Link>
      )}

      {/* Kennzahlen */}
      <section aria-label="Übersicht in Zahlen">
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-(--radius-card) border border-line bg-line md:grid-cols-4">
          {[
            { label: "Kleidungsstücke", value: data.counts.items },
            { label: "Verfügbar", value: data.counts.available },
            { label: "Outfits", value: data.counts.outfits },
            { label: "Noch nie getragen", value: data.counts.neverWorn },
          ].map((s) => (
            <div key={s.label} className="bg-surface p-5 md:p-6">
              <dt className="eyebrow">{s.label}</dt>
              <dd className="mt-3 font-display text-4xl font-medium tabular-nums text-ink">{s.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Zuletzt hinzugefügt */}
      <section>
        <SectionHeader
          eyebrow="Kleiderschrank"
          title="Zuletzt hinzugefügt"
          action={
            !isEmpty && (
              <Link href="/wardrobe" className="text-sm text-muted underline-offset-4 hover:text-ink hover:underline">
                {t.common.showAll}
              </Link>
            )
          }
        />
        {data.recentItems.length ? (
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-8">
            {data.recentItems.map((item) => (
              <ItemCard key={item.id} item={item} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={Shirt}
            title="Noch keine Kleidungsstücke"
            description="Füge dein erstes Teil hinzu. Die KI erkennt Kategorie, Farbe und Material automatisch – du bestätigst nur noch."
            action={
              <Link href="/wardrobe/new" className={buttonClasses("primary", "md")}>
                <Plus aria-hidden className="h-4 w-4" strokeWidth={1.5} />
                {t.nav.addItem}
              </Link>
            }
          />
        )}
      </section>

      {/* Outfits */}
      <section className="grid gap-12 lg:grid-cols-2">
        <div>
          <SectionHeader eyebrow="Outfits" title="Zuletzt gespeichert" />
          {data.recentOutfits.length ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
              {data.recentOutfits.map((o) => (
                <OutfitTile key={o.id} outfit={o} />
              ))}
            </div>
          ) : (
            <EmptyState icon={Layers} title="Noch keine Outfits" description="Gespeicherte Outfits aus Generator, Editor oder Stylist erscheinen hier." />
          )}
        </div>
        <div>
          <SectionHeader eyebrow="Outfits" title="Lieblingsoutfits" />
          {data.favoriteOutfits.length ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
              {data.favoriteOutfits.map((o) => (
                <OutfitTile key={o.id} outfit={o} />
              ))}
            </div>
          ) : (
            <EmptyState title="Noch keine Favoriten" description="Markiere Outfits als Favorit, um sie hier schnell wiederzufinden." />
          )}
        </div>
      </section>

      {/* Geplant & selten getragen */}
      <section className="grid gap-12 lg:grid-cols-[1fr_2fr]">
        <div>
          <SectionHeader eyebrow="Kalender" title="Geplante Outfits" />
          {data.upcoming.length ? (
            <ul className="divide-y divide-line rounded-(--radius-card) border border-line bg-surface">
              {data.upcoming.map((e) => (
                <li key={e.id} className="flex items-center gap-4 px-5 py-4">
                  <CalendarDays aria-hidden className="h-4 w-4 text-taupe" strokeWidth={1.25} />
                  <div>
                    <p className="text-sm text-ink">{e.outfitName ?? "Outfit noch offen"}</p>
                    <p className="text-xs text-muted">
                      {formatDate(e.entry_date)}
                      {e.occasion ? ` · ${e.occasion}` : ""}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={CalendarDays} title="Nichts geplant" description="Mit dem Outfit-Kalender (Phase 5) planst du Outfits für die kommenden Tage." />
          )}
        </div>
        <div>
          <SectionHeader eyebrow="Wiederentdecken" title="Selten getragen" />
          {data.rarelyWorn.length ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {data.rarelyWorn.map((item) => (
                <ItemCard
                  key={item.id}
                  item={item}
                  meta={item.wear_count === 0 ? "Noch nie getragen" : `Zuletzt: ${formatDate(item.last_worn_on)}`}
                />
              ))}
            </div>
          ) : (
            <EmptyState description="Hier erscheinen Teile, die du seit Längerem nicht getragen hast – sobald genug Nutzungsdaten vorliegen." title="Noch keine Hinweise" />
          )}
        </div>
      </section>

      {/* Fehlende Kleidungsstücke */}
      <Card className="flex flex-col gap-6 p-6 md:flex-row md:items-center md:p-8">
        <ShoppingBag aria-hidden className="h-7 w-7 shrink-0 text-taupe" strokeWidth={1} />
        <div className="flex-1">
          <p className="flex items-center gap-2 font-display text-2xl text-ink">
            Empfehlungen für fehlende Teile <PhaseBadge phase={4} />
          </p>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            Der Shopping-Assistent analysiert Lücken in deinem Schrank und berechnet nachvollziehbar, wie viele neue Kombinationen ein Kauf ermöglicht.
          </p>
        </div>
      </Card>
    </div>
  );
}
