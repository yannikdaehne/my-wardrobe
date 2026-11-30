"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LocateFixed, MapPin, Search } from "lucide-react";
import { saveHomeLocationAction, searchPlacesAction, setWeatherEnabledAction } from "@/app/(app)/settings/actions";
import type { HomeLocation } from "@/lib/db/weather";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/input";

type Place = { name: string; label: string; latitude: number; longitude: number; timezone: string | null };

/** Heimatort für das Wetter: Ortssuche (Open-Meteo) oder Gerätestandort (gerundet), Wetter an/aus. */
export function LocationForm({ location, weatherEnabled }: { location: HomeLocation; weatherEnabled: boolean }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function run(task: () => Promise<{ ok?: boolean; error?: string }>) {
    setError(null);
    start(async () => {
      const r = await task();
      if (r.error) setError(r.error);
      else {
        setPlaces(null);
        setQuery("");
        router.refresh();
      }
    });
  }

  function useDevice() {
    setError(null);
    if (!("geolocation" in navigator)) return setError("Dieser Browser kann den Standort nicht bestimmen.");
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        run(() =>
          saveHomeLocationAction({
            name: "Gerätestandort",
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? null,
          }),
        ),
      () => setError("Der Standort wurde nicht freigegeben. Suche den Ort stattdessen über den Namen."),
      { maximumAge: 600_000, timeout: 10_000 },
    );
  }

  return (
    <div className="max-w-md space-y-5">
      <label className="flex items-center gap-3 text-[15px] text-ink">
        <input type="checkbox" checked={weatherEnabled} disabled={pending} onChange={(e) => run(() => setWeatherEnabledAction(e.target.checked))} className="h-4 w-4 accent-(--ink)" />
        Wetter berücksichtigen (Übersicht, Outfit des Tages, Kalender)
      </label>

      <div>
        <p className="mb-2 flex items-center gap-2 text-sm text-ink-soft">
          <MapPin aria-hidden className="h-4 w-4 text-taupe" strokeWidth={1.5} />
          {location ? (
            <>
              <span className="text-ink">{location.name}</span>
              <button type="button" disabled={pending} onClick={() => run(() => saveHomeLocationAction(null))} className="ml-auto text-xs text-muted underline-offset-4 hover:text-ink hover:underline">
                Entfernen
              </button>
            </>
          ) : (
            "Kein Ort hinterlegt – ohne Ort gibt es kein Wetter."
          )}
        </p>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            start(async () => {
              const r = await searchPlacesAction(query);
              if (!r.ok) setError(r.error);
              else setPlaces(r.places);
            });
          }}
        >
          <Label htmlFor="place-query" className="sr-only">Ort suchen</Label>
          <Input id="place-query" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Ort suchen, z. B. Hamburg" />
          <Button type="submit" variant="secondary" disabled={pending || query.trim().length < 2}>
            <Search aria-hidden className="h-4 w-4" strokeWidth={1.5} /> Suchen
          </Button>
        </form>
        {places && (
          <ul className="mt-2 divide-y divide-line rounded-sm border border-line text-sm">
            {places.length === 0 && <li className="px-3 py-2 text-muted">Kein Ort gefunden.</li>}
            {places.map((p) => (
              <li key={`${p.latitude},${p.longitude}`}>
                <button type="button" disabled={pending} onClick={() => run(() => saveHomeLocationAction(p))} className="w-full px-3 py-2 text-left text-ink hover:bg-sunken">
                  {p.label}
                </button>
              </li>
            ))}
          </ul>
        )}
        <button type="button" onClick={useDevice} disabled={pending} className="mt-3 inline-flex items-center gap-2 text-xs text-muted underline-offset-4 hover:text-ink hover:underline">
          <LocateFixed aria-hidden className="h-3.5 w-3.5" strokeWidth={1.5} /> Gerätestandort verwenden (auf ca. 1 km gerundet)
        </button>
        <FieldError>{error}</FieldError>
      </div>
      <p className="text-xs leading-relaxed text-muted">
        Wetterdaten: Open-Meteo (kostenlos, ohne Konto). Übertragen werden nur der Suchbegriff bzw. die gerundeten Koordinaten.
      </p>
    </div>
  );
}
