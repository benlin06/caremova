// medication.schedule is a jsonb column. Structured shape:
//   { text?: string, frequency?: 'daily' | 'weekly', days?: number[],
//     times?: string[] }
// where days uses JS Date#getDay numbering (0 = Sunday … 6 = Saturday) and
// only applies when frequency is 'weekly'. `times` are "HH:MM" 24-hour
// clock times of day a dose is due — used to schedule reminder
// notifications (see lib/notifications.ts); a med with no times still
// tracks daily/weekly due-ness for the Today's Medications card but simply
// has no reminders to fire. Rows written before frequency existed hold just
// { text } — those are treated as due every day, matching the app's old
// behavior.

export type MedicationFrequency = 'daily' | 'weekly';

export type MedicationSchedule = {
  text?: string | null;
  frequency?: MedicationFrequency;
  days?: number[];
  times?: string[];
};

export const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// "HH:MM" 24-hour, minutes optional in input ("8" -> "08:00", "8:5" ->
// "08:05"). Returns null for anything out of range so callers can reject it.
export function normalizeTime(input: string): string | null {
  const match = /^(\d{1,2})(?::(\d{1,2}))?$/.exec(input.trim());
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = match[2] ? Number(match[2]) : 0;
  if (hour > 23 || minute > 59) return null;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function parseTime(time: string): { hour: number; minute: number } | null {
  const normalized = normalizeTime(time);
  if (!normalized) return null;
  const [hour, minute] = normalized.split(':').map(Number);
  return { hour, minute };
}

// 12-hour display for reminder-time chips ("08:00" -> "8:00 AM").
export function formatTimeLabel(time: string): string {
  const parsed = parseTime(time);
  if (!parsed) return time;
  const period = parsed.hour < 12 ? 'AM' : 'PM';
  const hour12 = parsed.hour % 12 === 0 ? 12 : parsed.hour % 12;
  return `${hour12}:${String(parsed.minute).padStart(2, '0')} ${period}`;
}

export function buildSchedule(fields: {
  scheduleText: string | null;
  frequency: MedicationFrequency;
  days: number[];
  times?: string[];
}): MedicationSchedule | null {
  const schedule: MedicationSchedule = { frequency: fields.frequency };
  if (fields.scheduleText) schedule.text = fields.scheduleText;
  if (fields.frequency === 'weekly') schedule.days = [...fields.days].sort((a, b) => a - b);
  const times = (fields.times ?? [])
    .map(normalizeTime)
    .filter((t): t is string => t !== null)
    .sort();
  if (times.length > 0) schedule.times = Array.from(new Set(times));
  return schedule;
}

export function isDueOn(schedule: MedicationSchedule | null, date: Date): boolean {
  if (schedule?.frequency !== 'weekly') return true;
  return (schedule.days ?? []).includes(date.getDay());
}

export function describeFrequency(schedule: MedicationSchedule | null): string | null {
  if (schedule?.frequency !== 'weekly') return null;
  const days = [...(schedule.days ?? [])].sort((a, b) => a - b);
  if (days.length === 0) return 'Weekly';
  return days.map((d) => DAY_LABELS[d]).join(', ');
}
