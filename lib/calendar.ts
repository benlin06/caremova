// Date helpers for the Shift Calendar. Everything here works in local time on
// purpose — a caretaker planning "Tuesday 8am" means their own Tuesday 8am,
// and the stored timestamptz round-trips through the browser's zone anyway.

export const DAYS_IN_WEEK = 7;

// The three shapes the calendar can be read in. One day at a time is what
// someone standing in the house wants; the week is the rota; the month is the
// planning view where a run of uncovered nights is visible as a pattern.
export type CalendarViewMode = 'day' | 'week' | 'month';

export const CALENDAR_VIEW_MODES: CalendarViewMode[] = ['day', 'week', 'month'];

export const CALENDAR_VIEW_LABEL: Record<CalendarViewMode, string> = {
  day: 'Day',
  week: 'Week',
  month: 'Month',
};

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

export function startOfMonth(date: Date): Date {
  const result = startOfDay(date);
  result.setDate(1);
  return result;
}

// Clamped: adding a month to Jan 31 gives Feb 28/29, not Mar 3. setMonth on
// its own overflows, which would make the month arrows skip February.
export function addMonths(date: Date, months: number): Date {
  const result = startOfDay(date);
  const targetDay = result.getDate();
  result.setDate(1);
  result.setMonth(result.getMonth() + months);
  const lastDay = new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate();
  result.setDate(Math.min(targetDay, lastDay));
  return result;
}

export function isSameMonth(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
}

// Every day drawn in the month grid: the weeks (Monday-first, like the rest
// of this file) that the month's own days fall in, so the grid always has
// whole rows and the leading/trailing days of the neighbouring months are
// included rather than left as holes. Length is 35 or 42 depending on how the
// month lands — a fixed six rows would add an empty week to most months.
export function monthGridDays(date: Date): Date[] {
  const gridStart = startOfWeek(startOfMonth(date));
  const monthEnd = new Date(date.getFullYear(), date.getMonth() + 1, 0);
  const spanDays = Math.round((startOfDay(monthEnd).getTime() - gridStart.getTime()) / 86400000) + 1;
  const length = Math.ceil(spanDays / DAYS_IN_WEEK) * DAYS_IN_WEEK;
  return Array.from({ length }, (_, i) => addDays(gridStart, i));
}

// The half-open [start, end) window a view covers, which is exactly what the
// scheduled-shift query needs. The month case spans the whole grid, not just
// the month, so the days bleeding in from either side aren't drawn empty.
export function visibleRange(mode: CalendarViewMode, anchor: Date): { start: Date; end: Date } {
  if (mode === 'day') {
    const start = startOfDay(anchor);
    return { start, end: addDays(start, 1) };
  }
  if (mode === 'week') {
    const start = startOfWeek(anchor);
    return { start, end: addDays(start, DAYS_IN_WEEK) };
  }
  const grid = monthGridDays(anchor);
  return { start: grid[0], end: addDays(grid[grid.length - 1], 1) };
}

// One step of the header's back/forward arrows, in whatever unit the current
// view is measured in.
export function stepAnchor(mode: CalendarViewMode, anchor: Date, direction: 1 | -1): Date {
  if (mode === 'day') return addDays(anchor, direction);
  if (mode === 'week') return addDays(anchor, direction * DAYS_IN_WEEK);
  return addMonths(anchor, direction);
}

// e.g. "Mon 11"
export function formatDayHeading(date: Date): string {
  return date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' });
}

// e.g. "Mon, Aug 11" — the day view's own heading, where there are no
// neighbouring columns to say which month is on screen.
export function formatDayLabel(date: Date): string {
  return date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

// e.g. "August 2026". The year is always shown: the month view is the one
// people page through far enough to lose track of it.
export function formatMonthLabel(date: Date): string {
  return date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

// Single-letter-ish weekday headers for the month grid, Monday first, in the
// viewer's locale. Derived from a known Monday rather than hardcoded so a
// non-English locale gets its own names.
export function weekdayInitials(): string[] {
  const monday = startOfWeek(new Date());
  return Array.from({ length: DAYS_IN_WEEK }, (_, i) =>
    addDays(monday, i).toLocaleDateString(undefined, { weekday: 'narrow' })
  );
}

// The heading over the calendar for the view that's showing, and the hint on
// the "jump back to now" control underneath it.
export function formatRangeLabel(mode: CalendarViewMode, anchor: Date): string {
  if (mode === 'day') return formatDayLabel(anchor);
  if (mode === 'week') return formatWeekRange(startOfWeek(anchor));
  return formatMonthLabel(anchor);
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
