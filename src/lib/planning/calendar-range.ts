/** Datumsbereiche für Monats- und Wochenansicht (Woche beginnt am Montag). Reine Logik. */

export type CalendarMode = "month" | "week";

const toDate = (s: string) => new Date(`${s}T12:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
export const shiftDays = (s: string, n: number) => {
  const d = toDate(s);
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
};

export function startOfWeek(s: string): string {
  const d = toDate(s);
  const dow = (d.getUTCDay() + 6) % 7; // Montag = 0
  return shiftDays(s, -dow);
}

export function calendarRange(anchor: string, mode: CalendarMode): { from: string; to: string; days: string[]; monthStart: string } {
  if (mode === "week") {
    const from = startOfWeek(anchor);
    const days = Array.from({ length: 7 }, (_, i) => shiftDays(from, i));
    return { from, to: days[6], days, monthStart: `${anchor.slice(0, 7)}-01` };
  }
  const monthStart = `${anchor.slice(0, 7)}-01`;
  const from = startOfWeek(monthStart);
  const next = toDate(monthStart);
  next.setUTCMonth(next.getUTCMonth() + 1);
  const lastOfMonth = shiftDays(iso(next), -1);
  const to = shiftDays(startOfWeek(lastOfMonth), 6);
  const days: string[] = [];
  for (let d = from; d <= to; d = shiftDays(d, 1)) days.push(d);
  return { from, to, days, monthStart };
}

/** Anker für „zurück/weiter“. */
export function stepAnchor(anchor: string, mode: CalendarMode, dir: -1 | 1): string {
  if (mode === "week") return shiftDays(startOfWeek(anchor), 7 * dir);
  const d = toDate(`${anchor.slice(0, 7)}-01`);
  d.setUTCMonth(d.getUTCMonth() + dir);
  return iso(d);
}
