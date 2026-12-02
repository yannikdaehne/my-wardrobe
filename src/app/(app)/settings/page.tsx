import Link from "next/link";
import type { Metadata } from "next";
import { Download } from "lucide-react";
import { signOut } from "@/app/(auth)/actions";
import { LocationForm } from "@/components/settings/location-form";
import { AiSettingsForm, DeleteAccount, ProfileForm } from "@/components/settings/settings-forms";
import { ThemeSwitcher } from "@/components/settings/theme-switcher";
import { PhaseBadge } from "@/components/ui/badge";
import { Button, buttonClasses } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { getAiBudgetStatus } from "@/lib/ai/budget";
import { requireUser } from "@/lib/auth";
import { getHomeSettings } from "@/lib/db/weather";
import { createClient } from "@/lib/supabase/server";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t.nav.settings };

function Section({ id, title, description, children }: { id: string; title: string; description?: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="grid gap-6 border-t border-line py-10 md:grid-cols-[16rem_1fr] md:gap-12">
      <div>
        <h2 id={`${id}-title`} className="font-display text-2xl font-medium text-ink">{title}</h2>
        {description && <p className="mt-2 text-sm leading-relaxed text-muted">{description}</p>}
      </div>
      <div>{children}</div>
    </section>
  );
}

const usd = new Intl.NumberFormat("de-DE", { style: "currency", currency: "USD", maximumFractionDigits: 2 });

export default async function SettingsPage() {
  const user = await requireUser();
  const supabase = await createClient();
  const [{ data: profile }, budget, home] = await Promise.all([
    supabase.from("user_profiles").select("display_name").maybeSingle(),
    getAiBudgetStatus(),
    getHomeSettings(),
  ]);

  return (
    <>
      <PageHeader title={t.nav.settings} description="Profil, Darstellung, Standort, KI-Kosten und Datenschutz." />

      <Section id="profile" title="Persönliches Profil" description={user.email ?? undefined}>
        <ProfileForm displayName={profile?.display_name ?? ""} />
      </Section>

      <Section id="appearance" title="Darstellung" description="Hell, Dunkel oder automatisch passend zu deinem System.">
        <ThemeSwitcher />
        <p className="mt-4 text-sm text-muted">Sprache: Deutsch (weitere Sprachen sind technisch vorbereitet).</p>
      </Section>

      <Section id="ai" title="KI-Einstellungen" description="Kosten werden anhand der Tokennutzung geschätzt; abgerechnet wird durch Anthropic.">
        <dl className="mb-8 grid max-w-md grid-cols-3 gap-px overflow-hidden rounded-(--radius-card) border border-line bg-line">
          {[
            { label: "Diesen Monat", value: usd.format(budget.spentUsd) },
            { label: "Limit", value: usd.format(budget.limitUsd) },
            { label: "Verbleibend", value: usd.format(budget.remainingUsd) },
          ].map((s) => (
            <div key={s.label} className="bg-surface p-4">
              <dt className="eyebrow">{s.label}</dt>
              <dd className="mt-2 text-lg tabular-nums text-ink">{s.value}</dd>
            </div>
          ))}
        </dl>
        <AiSettingsForm enabled={budget.enabled} limit={budget.limitUsd} />
      </Section>

      <Section id="location" title="Standort und Wetter" description="Für wettergerechte Vorschläge auf der Übersicht und im Kalender.">
        <LocationForm location={home.location} weatherEnabled={home.weatherEnabled} />
      </Section>

      <Section id="more" title="Weitere Einstellungen">
        <ul className="max-w-md space-y-3 text-[15px] text-ink-soft">
          <li>
            <Link href="/wishlist" className="flex items-center justify-between gap-4 text-ink hover:underline underline-offset-2">
              Monatsbudget (auf der Wunschliste) <span aria-hidden>→</span>
            </Link>
          </li>
          <li>
            <Link href="/style-profile" className="flex items-center justify-between gap-4 text-ink hover:underline underline-offset-2">
              Stilprofil, Größen, bevorzugte Marken und Shops <span aria-hidden>→</span>
            </Link>
          </li>
          {[
            { label: "Benachrichtigungen", phase: 6 },
          ].map((i) => (
            <li key={i.label} className="flex items-center justify-between gap-4">
              {i.label} <PhaseBadge phase={i.phase} />
            </li>
          ))}
        </ul>
      </Section>

      <Section id="privacy" title="Datenschutz und Export" description="Deine Daten und Bilder sind privat und nur für dich zugänglich.">
        <a href="/api/export" download className={buttonClasses("secondary", "md")}>
          <Download aria-hidden className="h-4 w-4" strokeWidth={1.5} />
          Alle Daten exportieren (JSON)
        </a>
        <p className="mt-3 max-w-md text-xs leading-relaxed text-muted">
          Enthält alle Datensätze sowie zeitlich begrenzte Download-Links (24 Stunden) zu deinen Bildern.
        </p>
        <p className="mt-6 flex gap-5 text-sm">
          <Link href="/datenschutz" className="text-ink underline underline-offset-4">Datenschutzerklärung</Link>
          <Link href="/impressum" className="text-ink underline underline-offset-4">Impressum</Link>
        </p>
      </Section>

      <Section id="account" title="Account">
        <form action={signOut} className="mb-10">
          <Button type="submit" variant="secondary">{t.auth.signOut}</Button>
        </form>
        <DeleteAccount />
      </Section>
    </>
  );
}
