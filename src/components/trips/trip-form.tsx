"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { MapPin } from "lucide-react";
import { searchPlacesAction } from "@/app/(app)/settings/actions";
import { saveTripAction, type TripInput } from "@/app/(app)/trips/actions";
import { Button } from "@/components/ui/button";
import { ChipInput } from "@/components/ui/chip-input";
import { FieldError, Input, Label } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

const ACTIVITIES = ["Stadt", "Büro/Geschäftstermine", "Restaurant", "Strand", "Wandern", "Sport", "Ski", "Museum", "Konzert", "Hochzeit"];
const OCCASIONS = ["Hochzeit", "Geschäftsessen", "Gala", "Theater", "Taufe", "Beerdigung"];

type Place = { name: string; label: string; latitude: number; longitude: number; timezone: string | null };

/** Reise anlegen/bearbeiten. Das Reiseziel wird über die Ortssuche (Open-Meteo) mit Koordinaten für das Wetter verknüpft. */
export function TripForm({ id, initial, onDone }: { id?: string; initial?: Partial<TripInput>; onDone?: () => void }) {
  const router = useRouter();
  const [destination, setDestination] = useState(initial?.destination ?? "");
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(
    initial?.latitude != null && initial?.longitude != null ? { latitude: initial.latitude, longitude: initial.longitude } : null,
  );
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [startDate, setStart] = useState(initial?.startDate ?? "");
  const [endDate, setEnd] = useState(initial?.endDate ?? "");
  const [activities, setActivities] = useState<string[]>(initial?.activities ?? []);
  const [occasions, setOccasions] = useState<string[]>(initial?.specialOccasions ?? []);
  const [carryOn, setCarryOn] = useState(initial?.carryOnOnly ?? false);
  const [laundry, setLaundry] = useState(initial?.laundryAvailable == null ? "" : initial.laundryAvailable ? "yes" : "no");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function findPlace() {
    setError(null);
    start(async () => {
      const r = await searchPlacesAction(destination);
      if (!r.ok) setError(r.error);
      else setPlaces(r.places);
    });
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const r = await saveTripAction(id ?? null, {
        destination: destination.trim(),
        latitude: coords?.latitude ?? null,
        longitude: coords?.longitude ?? null,
        startDate,
        endDate,
        activities,
        specialOccasions: occasions,
        carryOnOnly: carryOn,
        laundryAvailable: laundry === "" ? null : laundry === "yes",
        notes: notes.trim() || null,
      });
      if (!r.ok) return setError(r.error);
      onDone?.();
      if (!id) router.push(`/trips/${r.data.id}`);
      else router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <div>
        <Label htmlFor="trip-dest">Reiseziel</Label>
        <div className="flex gap-2">
          <Input
            id="trip-dest"
            value={destination}
            onChange={(e) => {
              setDestination(e.target.value);
              setCoords(null);
            }}
            placeholder="z. B. Lissabon"
            maxLength={200}
            required
          />
          <Button type="button" variant="secondary" onClick={findPlace} disabled={pending || destination.trim().length < 2}>
            <MapPin aria-hidden className="h-4 w-4" strokeWidth={1.5} /> Ort finden
          </Button>
        </div>
        <p className="mt-1 text-xs text-muted">
          {coords ? "Ort verknüpft – das Wetter wird ab 16 Tage vor Reisebeginn angezeigt." : "Mit „Ort finden“ verknüpfst du das Ziel für die Wettervorhersage."}
        </p>
        {places && (
          <ul className="mt-2 divide-y divide-line rounded-sm border border-line text-sm">
            {places.length === 0 && <li className="px-3 py-2 text-muted">Kein Ort gefunden.</li>}
            {places.map((p) => (
              <li key={`${p.latitude},${p.longitude}`}>
                <button
                  type="button"
                  onClick={() => {
                    setDestination(p.name);
                    setCoords({ latitude: p.latitude, longitude: p.longitude });
                    setPlaces(null);
                  }}
                  className="w-full px-3 py-2 text-left text-ink hover:bg-sunken"
                >
                  {p.label}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor="trip-start">Von</Label>
          <Input id="trip-start" type="date" value={startDate} onChange={(e) => setStart(e.target.value)} required />
        </div>
        <div>
          <Label htmlFor="trip-end">Bis</Label>
          <Input id="trip-end" type="date" value={endDate} min={startDate || undefined} onChange={(e) => setEnd(e.target.value)} required />
        </div>
      </div>
      <div>
        <Label htmlFor="trip-act">Aktivitäten</Label>
        <ChipInput id="trip-act" value={activities} onChange={setActivities} suggestions={ACTIVITIES} placeholder="z. B. Stadt, Strand" max={12} />
      </div>
      <div>
        <Label htmlFor="trip-occ">Besondere Anlässe</Label>
        <ChipInput id="trip-occ" value={occasions} onChange={setOccasions} suggestions={OCCASIONS} placeholder="z. B. Hochzeit" max={12} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="flex items-center gap-3 text-sm text-ink">
          <input type="checkbox" checked={carryOn} onChange={(e) => setCarryOn(e.target.checked)} className="h-4 w-4 accent-(--ink)" /> Nur Handgepäck
        </label>
        <div>
          <Label htmlFor="trip-laundry" className="sr-only">Waschmöglichkeit</Label>
          <Select id="trip-laundry" value={laundry} onChange={(e) => setLaundry(e.target.value)}>
            <option value="">Waschen vor Ort: unbekannt</option>
            <option value="yes">Waschen vor Ort möglich</option>
            <option value="no">Kein Waschen vor Ort</option>
          </Select>
        </div>
      </div>
      <div>
        <Label htmlFor="trip-notes">Notizen</Label>
        <Textarea id="trip-notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={4000} className="min-h-20" />
      </div>
      <FieldError>{error}</FieldError>
      <Button type="submit" disabled={pending}>{id ? "Speichern" : "Reise anlegen"}</Button>
    </form>
  );
}
