"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Check, ChevronLeft, ChevronRight, Layers, Search, Sparkles, Trash2, X } from "lucide-react";
import { autoPlanAction, confirmWornAction, deleteEntryAction, planEntryAction, skipEntryAction } from "@/app/(app)/calendar/actions";
import type { CalendarEntryView, CalendarView } from "@/lib/db/planning";
import type { OutfitCard } from "@/lib/db/types";
import { type CalendarMode, stepAnchor } from "@/lib/planning/calendar-range";
import { dressHint, weatherLabel } from "@/lib/weather/weather";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { WeatherIcon } from "./weather-icon";

const WEEKDAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const STATUS: Record<CalendarEntryView["status"], string> = { planned: "Geplant", worn: "Getragen", skipped: "Ausgelassen" };

function Thumb({ outfit, className }: { outfit: OutfitCard; className?: string }) {
  const src = outfit.modelImageUrl ?? outfit.imageUrls[0];
  return (
    <span className={cn("block overflow-hidden rounded-sm border border-line bg-photo", className)}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" className={cn("h-full w-full", outfit.modelImageUrl ? "object-cover" : "object-contain p-0.5")} />
      ) : (
        <Layers aria-hidden className="m-auto h-full w-4 text-line-strong" strokeWidth={1} />
      )}
    </span>
  );
}

export function CalendarBoard({ view, mode, anchor, days, monthStart }: { view: CalendarView; mode: CalendarMode; anchor: string; days: string[]; monthStart: string }) {
  const router = useRouter();
  const [selected, setSelected] = useState<string>(days.includes(view.today) ? view.today : (days.find((d) => d.startsWith(monthStart.slice(0, 7))) ?? days[0]));
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const byDate = useMemo(() => {
    const m = new Map<string, CalendarEntryView[]>();
    for (const e of view.entries) m.set(e.date, [...(m.get(e.date) ?? []), e]);
    return m;
  }, [view.entries]);

  const go = (next: { date?: string; view?: CalendarMode }) => {
    const sp = new URLSearchParams();
    sp.set("date", next.date ?? anchor);
    if ((next.view ?? mode) === "week") sp.set("view", "week");
    router.push(`/calendar?${sp}`);
  };

  function run(task: () => Promise<{ ok: boolean; error?: string; data?: unknown }>, success?: (data: unknown) => string | null) {
    setError(null);
    setMessage(null);
    start(async () => {
      const r = await task();
      if (!r.ok) setError(r.error ?? "Fehler");
      else if (success) setMessage(success(r.data));
      router.refresh();
    });
  }

  const title =
    mode === "month"
      ? new Date(`${monthStart}T12:00:00`).toLocaleDateString("de-DE", { month: "long", year: "numeric" })
      : `${new Date(`${days[0]}T12:00:00`).toLocaleDateString("de-DE", { day: "numeric", month: "short" })} – ${new Date(`${days[6]}T12:00:00`).toLocaleDateString("de-DE", { day: "numeric", month: "short", year: "numeric" })}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button type="button" aria-label="Zurück" onClick={() => go({ date: stepAnchor(anchor, mode, -1) })} className="flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-sunken hover:text-ink">
            <ChevronLeft aria-hidden className="h-4 w-4" />
          </button>
          <h2 className="min-w-44 text-center font-display text-2xl text-ink">{title}</h2>
          <button type="button" aria-label="Weiter" onClick={() => go({ date: stepAnchor(anchor, mode, 1) })} className="flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-sunken hover:text-ink">
            <ChevronRight aria-hidden className="h-4 w-4" />
          </button>
          <Button size="sm" variant="ghost" onClick={() => { setSelected(view.today); go({ date: view.today }); }}>Heute</Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div role="tablist" aria-label="Ansicht" className="flex gap-1">
            {(["month", "week"] as const).map((m) => (
              <button key={m} role="tab" aria-selected={m === mode} onClick={() => go({ view: m })} className={cn("rounded-full px-3.5 py-1.5 text-sm", m === mode ? "bg-ink text-on-ink" : "text-muted hover:text-ink")}>
                {m === "month" ? "Monat" : "Woche"}
              </button>
            ))}
          </div>
          <Button
            size="sm"
            variant="secondary"
            disabled={pending}
            onClick={() =>
              run(
                () => autoPlanAction(view.today, 7),
                (d) => {
                  const r = d as { planned: number; skipped: number };
                  return r.planned
                    ? `${r.planned} Tag${r.planned === 1 ? "" : "e"} geplant${r.skipped ? `, ${r.skipped} ohne passendes Outfit` : ""}.`
                    : r.skipped ? "Für die freien Tage passt keines deiner Outfits." : "Die nächsten 7 Tage sind bereits geplant.";
                },
              )
            }
          >
            <Sparkles aria-hidden className="h-3.5 w-3.5" strokeWidth={1.5} /> Nächste 7 Tage planen
          </Button>
        </div>
      </div>

      {(message || error) && (
        <p role="status" className={cn("rounded-sm border border-line bg-surface px-4 py-3 text-sm", error ? "text-danger" : "text-ink-soft")}>{error ?? message}</p>
      )}
      {view.weatherStatus === "no_location" && (
        <p className="text-xs text-muted">Tipp: Mit einem Ort in den <Link href="/settings#location" className="underline underline-offset-4">Einstellungen</Link> zeigt der Kalender das Wetter der nächsten 16 Tage und plant wettergerecht.</p>
      )}

      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <div className="overflow-hidden rounded-(--radius-card) border border-line bg-line">
          <div className="grid grid-cols-7 gap-px">
            {WEEKDAYS.map((w) => (
              <div key={w} className="bg-surface px-2 py-2 text-center text-[11px] tracking-wide text-muted uppercase">{w}</div>
            ))}
            {days.map((d) => {
              const entries = byDate.get(d) ?? [];
              const w = view.weather[d];
              const outside = mode === "month" && !d.startsWith(monthStart.slice(0, 7));
              const isToday = d === view.today;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => setSelected(d)}
                  aria-pressed={selected === d}
                  aria-label={new Date(`${d}T12:00:00`).toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" })}
                  className={cn(
                    "flex flex-col gap-1 bg-surface p-1.5 text-left transition-colors hover:bg-sunken/60 sm:p-2",
                    mode === "month" ? "min-h-20 sm:min-h-28" : "min-h-56",
                    outside && "bg-canvas text-muted",
                    selected === d && "ring-2 ring-ink ring-inset",
                  )}
                >
                  <span className="flex items-center justify-between gap-1">
                    <span className={cn("flex h-6 w-6 items-center justify-center rounded-full text-xs tabular-nums", isToday ? "bg-ink text-on-ink" : "text-ink-soft")}>{Number(d.slice(8))}</span>
                    {w && (
                      <span className="hidden items-center gap-0.5 text-[10px] text-muted sm:flex">
                        <WeatherIcon code={w.code} className="h-3.5 w-3.5" /> {w.tempMax}°
                      </span>
                    )}
                  </span>
                  {entries.map((e) => (
                    <span key={e.id} className={cn("flex items-center gap-1", e.status === "skipped" && "opacity-40")}>
                      {e.outfit ? (
                        <Thumb outfit={e.outfit} className={mode === "month" ? "h-9 w-7 sm:h-12 sm:w-9" : "h-24 w-18"} />
                      ) : (
                        <span className="truncate text-[10px] text-ink-soft">{e.occasion ?? e.notes}</span>
                      )}
                      {e.status === "worn" && <Check aria-label="Getragen" className="h-3 w-3 text-success" />}
                    </span>
                  ))}
                </button>
              );
            })}
          </div>
        </div>

        <DayPanel
          key={`${selected}-${(byDate.get(selected) ?? []).map((e) => `${e.id}:${e.status}`).join(",")}`}
          date={selected}
          today={view.today}
          entries={byDate.get(selected) ?? []}
          weather={view.weather[selected]}
          outfits={view.outfits}
          pending={pending}
          run={run}
        />
      </div>
    </div>
  );
}

function DayPanel({
  date,
  today,
  entries,
  weather,
  outfits,
  pending,
  run,
}: {
  date: string;
  today: string;
  entries: CalendarEntryView[];
  weather: CalendarView["weather"][string] | undefined;
  outfits: OutfitCard[];
  pending: boolean;
  run: (task: () => Promise<{ ok: boolean; error?: string; data?: unknown }>, success?: (d: unknown) => string | null) => void;
}) {
  const [editing, setEditing] = useState<CalendarEntryView | "new" | null>(entries.length ? null : "new");
  const [query, setQuery] = useState("");
  const editEntry = editing && editing !== "new" ? editing : null;
  const [outfitId, setOutfitId] = useState<string | null>(editEntry?.outfit?.id ?? null);
  const [occasion, setOccasion] = useState(editEntry?.occasion ?? "");
  const [notes, setNotes] = useState(editEntry?.notes ?? "");
  const [formError, setFormError] = useState<string | null>(null);

  const filtered = outfits.filter((o) => o.name.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 30);
  const past = date <= today;

  function openEdit(e: CalendarEntryView | "new") {
    setEditing(e);
    setOutfitId(e === "new" ? null : (e.outfit?.id ?? null));
    setOccasion(e === "new" ? "" : (e.occasion ?? ""));
    setNotes(e === "new" ? "" : (e.notes ?? ""));
    setFormError(null);
  }

  return (
    <aside aria-label="Tag" className="space-y-5 rounded-(--radius-card) border border-line bg-surface p-5">
      <div>
        <p className="font-display text-xl text-ink">{new Date(`${date}T12:00:00`).toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" })}</p>
        {weather ? (
          <div className="mt-2 space-y-1 text-sm text-ink-soft">
            <p className="flex items-center gap-2">
              <WeatherIcon code={weather.code} className="h-4 w-4" /> {weatherLabel(weather.code)} · {weather.tempMin}–{weather.tempMax} °C
              {weather.precipProbability != null ? ` · Regen ${weather.precipProbability} %` : ""}
            </p>
            <p className="text-xs text-muted">{dressHint(weather)}</p>
          </div>
        ) : (
          <p className="mt-1 text-xs text-muted">Keine Wettervorhersage für diesen Tag.</p>
        )}
      </div>

      {entries.length > 0 && (
        <ul className="space-y-3">
          {entries.map((e) => (
            <li key={e.id} className="flex gap-3">
              {e.outfit && (
                <Link href={`/outfits/${e.outfit.id}`} className="shrink-0">
                  <Thumb outfit={e.outfit} className="h-20 w-15" />
                </Link>
              )}
              <div className="min-w-0 flex-1 space-y-1">
                <p className="truncate text-sm text-ink">{e.outfit?.name ?? e.occasion ?? "Eintrag"}</p>
                <p className="text-xs text-muted">{[STATUS[e.status], e.outfit ? e.occasion : null].filter(Boolean).join(" · ")}</p>
                {e.notes && <p className="text-xs text-ink-soft">{e.notes}</p>}
                <div className="flex flex-wrap gap-1 pt-1">
                  {e.status === "planned" && e.outfit && past && (
                    <Button size="sm" onClick={() => run(() => confirmWornAction(e.id), () => "Als getragen bestätigt.")} disabled={pending}>
                      <Check aria-hidden className="h-3.5 w-3.5" /> Getragen
                    </Button>
                  )}
                  {e.status === "planned" && (
                    <>
                      <Button size="sm" variant="ghost" onClick={() => openEdit(e)} disabled={pending}>Ändern</Button>
                      {past && <Button size="sm" variant="ghost" onClick={() => run(() => skipEntryAction(e.id))} disabled={pending}>Ausgelassen</Button>}
                    </>
                  )}
                  <button type="button" aria-label="Eintrag löschen" onClick={() => run(() => deleteEntryAction(e.id))} disabled={pending} className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:text-ink">
                    <Trash2 aria-hidden className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </button>
                </div>
                {e.status === "worn" && <p className="text-[11px] text-muted">Löschen entfernt nur den Kalendereintrag; der Trage-Verlauf bleibt am Outfit erhalten.</p>}
              </div>
            </li>
          ))}
        </ul>
      )}

      {editing ? (
        <form
          className="space-y-3 border-t border-line pt-4"
          onSubmit={(ev) => {
            ev.preventDefault();
            if (!outfitId && !occasion.trim() && !notes.trim()) return setFormError("Bitte ein Outfit wählen oder einen Anlass eintragen.");
            run(
              () => planEntryAction({ entryId: editEntry?.id ?? null, date, outfitId, occasion: occasion.trim() || null, notes: notes.trim() || null }),
              () => {
                setEditing(null);
                return "Gespeichert.";
              },
            );
          }}
        >
          <div className="flex items-center justify-between">
            <p className="eyebrow">{editEntry ? "Eintrag ändern" : "Outfit planen"}</p>
            {entries.length > 0 && (
              <button type="button" aria-label="Abbrechen" onClick={() => setEditing(null)} className="text-muted hover:text-ink"><X aria-hidden className="h-4 w-4" /></button>
            )}
          </div>
          {outfits.length === 0 ? (
            <p className="text-sm text-muted">Noch keine gespeicherten Outfits. <Link href="/outfits/new" className="text-ink underline underline-offset-4">Outfit anlegen</Link></p>
          ) : (
            <>
              <div className="relative">
                <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
                <Input aria-label="Outfit suchen" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Outfit suchen" className="h-9 pl-8 text-sm" />
              </div>
              <ul className="grid max-h-64 grid-cols-3 gap-2 overflow-y-auto pr-1">
                {filtered.map((o) => (
                  <li key={o.id}>
                    <button type="button" onClick={() => setOutfitId(o.id === outfitId ? null : o.id)} aria-pressed={o.id === outfitId} className="w-full text-left">
                      <Thumb outfit={o} className={cn("aspect-[3/4] w-full", o.id === outfitId && "ring-2 ring-ink ring-offset-1")} />
                      <span className="mt-1 line-clamp-2 block text-[11px] leading-tight text-ink-soft">{o.name}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label htmlFor="cal-occasion" className="text-xs">Anlass</Label>
              <Input id="cal-occasion" value={occasion} onChange={(e) => setOccasion(e.target.value)} maxLength={120} placeholder="z. B. Büro" className="h-9 text-sm" />
            </div>
            <div>
              <Label htmlFor="cal-notes" className="text-xs">Notiz</Label>
              <Input id="cal-notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} className="h-9 text-sm" />
            </div>
          </div>
          <FieldError>{formError}</FieldError>
          <Button type="submit" size="sm" disabled={pending}>Speichern</Button>
        </form>
      ) : (
        <Button size="sm" variant="secondary" onClick={() => openEdit("new")}>Weiteres Outfit planen</Button>
      )}
    </aside>
  );
}
