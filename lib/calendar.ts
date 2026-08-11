// Date helpers for the Shift Calendar's week view. Everything here works in
// local time on purpose — a caretaker planning "Tuesday 8am" means their own
// Tuesday 8am, and the stored timestamptz round-trips through the browser's
// zone anyway.

export const DAYS_IN_WEEK = 7;

// Weeks start Monday. Sunday-first is a US convention, but a care rota reads
// better with the weekend adjacent at the end.
export function startOfWeek(date: Date): Date {
  const result = startOfDay(date);
  // getDay(): 0 = Sunday … 6 = Saturday. Shift so Monday is 0.
  const offset = (result.getDay() + 6) % 7;
  result.setDate(result.getDate() - offset);
  return result;
}

export function startOfDay(date: Date): Date {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);
  return result;
}

export function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

// The seven days of the week containing `date`, Monday first.
export function weekDays(date: Date): Date[] {
  const start = startOfWeek(date);
  return Array.from({ length: DAYS_IN_WEEK }, (_, i) => addDays(start, i));
}

// e.g. "Mon 11"
export function formatDayHeading(date: Date): string {
  return date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' });
}

// e.g. "Aug 10 – 16" or "Aug 28 – Sep 3" when the week straddles a month.
export function formatWeekRange(weekStart: Date): string {
  const weekEnd = addDays(weekStart, DAYS_IN_WEEK - 1);
  const startLabel = weekStart.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const endLabel =
    weekStart.getMonth() === weekEnd.getMonth()
      ? weekEnd.toLocaleDateString(undefined, { day: 'numeric' })
      : weekEnd.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return `${startLabel} – ${endLabel}`;
}

// Which day a slot falls on, said the way someone would say it out loud:
// "Today", "Tomorrow", then the weekday. Used away from the calendar grid
// (the Shift tab's coverage notice, conflict warnings), where there are no
// day columns to give a bare time its date.
export function formatSlotDayTime(startIso: string): string {
  const start = new Date(startIso);
  const today = startOfDay(new Date());
  if (isSameDay(start, today)) return 'Today';
  if (isSameDay(start, addDays(today, 1))) return 'Tomorrow';
  return start.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
}

// e.g. "8:00 AM – 4:00 PM", with the end date spelled out when the slot runs
// past midnight (an overnight shift is normal here, and "8:00 PM – 6:00 AM"
// alone reads as a ten-hour gap backwards).
export function formatSlotTimeRange(startIso: string, endIso: string): string {
  const start = new Date(startIso);
  const end = new Date(endIso);
  const startLabel = start.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const endLabel = end.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  if (isSameDay(start, end)) return `${startLabel} – ${endLabel}`;
  const endDay = end.toLocaleDateString(undefined, { weekday: 'short' });
  return `${startLabel} – ${endLabel} (${endDay})`;
}

// Whole hours and minutes between two ISO timestamps, e.g. "8h" / "7h 30m".
export function formatSlotLength(startIso: string, endIso: string): string {
  const minutes = Math.max(
    0,
    Math.round((new Date(endIso).getTime() - new Date(startIso).getTime()) / 60000)
  );
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest}m`;
  if (rest === 0) return `${hours}h`;
  return `${hours}h ${rest}m`;
}
