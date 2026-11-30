import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PackingBoard } from "@/components/trips/packing-board";
import { TripHeaderActions } from "@/components/trips/trip-header-actions";
import { WeatherIcon } from "@/components/planning/weather-icon";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth";
import { getPickerItems } from "@/lib/db/outfits";
import { getTripDetail, isCarryOn, tripSeasons } from "@/lib/db/trips";
import { packingQuantities } from "@/lib/planning/packing";
import { weatherLabel } from "@/lib/weather/weather";

export const metadata: Metadata = { title: "Reise" };

const fmt = (d: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" }) => new Date(`${d}T12:00:00`).toLocaleDateString("de-DE", opts);

export default async function TripPage({ params }: PageProps<"/trips/[id]">) {
  await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [detail, pieces] = await Promise.all([getTripDetail(id), getPickerItems()]);
  if (!detail) notFound();
  const { trip, weather } = detail;
  const quantities = packingQuantities({
    days: detail.days,
    tempMin: weather.status === "ok" ? weather.tempMin : null,
    tempMax: weather.status === "ok" ? weather.tempMax : null,
    seasons: tripSeasons(trip),
    laundry: trip.laundry_available === true,
    carryOnOnly: isCarryOn(trip),
    formalOccasion: trip.special_occasions.length > 0,
    activities: trip.activities,
    wet: weather.status === "ok" ? weather.wet : false,
  });

  return (
    <>
      <Link href="/trips" className="mb-6 inline-flex items-center gap-2 text-sm text-muted hover:text-ink">
        <ArrowLeft aria-hidden className="h-4 w-4" strokeWidth={1.5} /> Reisen
      </Link>
      <PageHeader
        eyebrow={`${fmt(trip.start_date, { day: "numeric", month: "short" })} – ${fmt(trip.end_date)} · ${detail.days} Tag${detail.days === 1 ? "" : "e"}`}
        title={trip.destination}
        description={[
          trip.activities.length ? `Aktivitäten: ${trip.activities.join(", ")}` : null,
          trip.special_occasions.length ? `Anlässe: ${trip.special_occasions.join(", ")}` : null,
          isCarryOn(trip) ? "Nur Handgepäck" : null,
          trip.laundry_available === true ? "Waschen vor Ort möglich" : trip.laundry_available === false ? "Kein Waschen vor Ort" : null,
        ]
          .filter(Boolean)
          .join(" · ") || undefined}
        actions={
          <TripHeaderActions
            id={trip.id}
            initial={{
              destination: trip.destination,
              latitude: trip.latitude,
              longitude: trip.longitude,
              startDate: trip.start_date,
              endDate: trip.end_date,
              activities: trip.activities,
              specialOccasions: trip.special_occasions,
              carryOnOnly: isCarryOn(trip),
              laundryAvailable: trip.laundry_available,
              notes: trip.notes,
            }}
          />
        }
      />

      <section aria-label="Wetter am Reiseziel" className="mb-10 rounded-(--radius-card) border border-line bg-surface p-5">
        <p className="eyebrow mb-3">Wetter am Reiseziel</p>
        {weather.status === "ok" ? (
          <>
            <p className="mb-4 text-sm text-ink-soft">
              Gefühlt {weather.tempMin} bis {weather.tempMax} °C{weather.wet ? " · mehrere Regentage" : ""}
              {!weather.complete && " · Vorhersage noch nicht für alle Reisetage"}
            </p>
            <ul className="flex gap-4 overflow-x-auto pb-1 text-center text-xs text-muted">
              {weather.days.map((d) => (
                <li key={d.date} className="flex min-w-12 flex-col items-center gap-1" title={weatherLabel(d.code)}>
                  <span>{fmt(d.date, { weekday: "short", day: "numeric" })}</span>
                  <WeatherIcon code={d.code} className="h-4 w-4" />
                  <span className="tabular-nums text-ink-soft">{d.tempMax}°</span>
                  <span className="tabular-nums">{d.tempMin}°</span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="text-sm text-muted">
            {weather.status === "too_far"
              ? "Die Vorhersage gibt es ab 16 Tage vor Reisebeginn. Bis dahin richtet sich die Packliste nach der Jahreszeit – erstelle sie kurz vor der Reise neu, um das Wetter zu berücksichtigen."
              : weather.status === "no_location"
                ? "Kein Ort verknüpft – bearbeite die Reise und nutze „Ort finden“, um das Wetter zu berücksichtigen."
                : weather.status === "past"
                  ? "Die Reise liegt in der Vergangenheit."
                  : "Das Wetter konnte gerade nicht geladen werden."}
          </p>
        )}
      </section>

      <PackingBoard
        tripId={trip.id}
        list={detail.list}
        quantities={quantities}
        wardrobe={pieces.map((p) => ({ id: p.id, name: p.name, brand: p.brand, imageUrl: p.imageUrl, slot: p.slot, status: p.status }))}
      />
    </>
  );
}
