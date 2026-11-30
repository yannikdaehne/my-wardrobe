import type { Metadata } from "next";
import { CalendarBoard } from "@/components/planning/calendar-board";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth";
import { getCalendarView, todayIn } from "@/lib/db/planning";
import { getHomeSettings } from "@/lib/db/weather";
import { calendarRange, type CalendarMode } from "@/lib/planning/calendar-range";

export const metadata: Metadata = { title: "Outfit-Kalender" };

export default async function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  await requireUser();
  const sp = await searchParams;
  const home = await getHomeSettings();
  const today = todayIn(home.location?.timezone);
  const mode: CalendarMode = sp.view === "week" ? "week" : "month";
  const anchor = typeof sp.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) && !Number.isNaN(Date.parse(sp.date)) ? sp.date : today;
  const range = calendarRange(anchor, mode);
  const view = await getCalendarView(range.from, range.to);

  return (
    <>
      <PageHeader
        eyebrow="Planung"
        title="Outfit-Kalender"
        description="Plane Outfits für einzelne Tage oder lass die nächste Woche automatisch füllen – mit Wetter, ohne Wiederholungen. „Getragen“ zählt erst nach deiner Bestätigung."
      />
      <CalendarBoard view={view} mode={mode} anchor={anchor} days={range.days} monthStart={range.monthStart} />
    </>
  );
}
