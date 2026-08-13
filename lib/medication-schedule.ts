// medication.schedule is a jsonb column. Structured shape:
//   { text?: string, frequency?: 'daily' | 'weekly', days?: number[],
//     times?: string[], needsTimeReview?: boolean }
// where days uses JS Date#getDay numbering (0 = Sunday … 6 = Saturday) and
// only applies when frequency is 'weekly'. `times` are "HH:MM" 24-hour
// clock times of day this medication is actually due — the scheduled dose
// slots, not just reminder times. A medication with no times is a single
// dose with no fixed time of day ("anytime" — see doseSlots below); one
// still tracks daily/weekly due-ness for Today's Medications, it just isn't
// split into more than one slot per due day.
//
// `text` and `needsTimeReview` exist only for medications carried over from
// the old free-text schedule field (see the migration in
// supabase/migrations/20260812020000_medication_dose_times.sql): `text` is
// the original wording, kept so the person fixing the schedule has it for
// reference, and `needsTimeReview` is set when that wording couldn't be
// turned into real times with any confidence, so a single unspecified slot
// was used instead. Neither is written by the app going forward — the Add/
// Edit Medication sheets only ever set frequency/days/times.

export type MedicationFrequency = 'daily' | 'weekly';

export type MedicationSchedule = {
  text?: string | null;
  frequency?: MedicationFrequency;
  days?: number[];
  times?: string[];
  needsTimeReview?: boolean;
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

// 12-hour display for dose-time chips ("08:00" -> "8:00 AM").
export function formatTimeLabel(time: string): string {
  const parsed = parseTime(time);
  if (!parsed) return time;
  const period = parsed.hour < 12 ? 'AM' : 'PM';
  const hour12 = parsed.hour % 12 === 0 ? 12 : parsed.hour % 12;
  return `${hour12}:${String(parsed.minute).padStart(2, '0')} ${period}`;
}

// A moment's local time of day as "HH:MM" — the same format `times` is
// stored in, so a medication_log row's scheduled_time/administered_time can
// be compared against a schedule's dose slots.
export function timeOfDay(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

// Today's date (or `base`) at the given "HH:MM", as an ISO string — how a
// dose slot becomes the scheduled_time stamped on the medication_log row it
// produces.
export function withTimeToday(time: string, base: Date = new Date()): string {
  const parsed = parseTime(time);
  const d = new Date(base);
  if (parsed) d.setHours(parsed.hour, parsed.minute, 0, 0);
  return d.toISOString();
}

export function buildSchedule(fields: {
  frequency: MedicationFrequency;
  days: number[];
  times?: string[];
}): MedicationSchedule | null {
  const schedule: MedicationSchedule = { frequency: fields.frequency };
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

// Best-effort read of a legacy free-text schedule description ("Twice
// daily", "TID", "at bedtime") into evenly spaced dose times. Used both by
// the one-time SQL migration (mirrored there in plain SQL — keep the two in
// sync if this changes) and, as a safety net, by effectiveSchedule below so
// a medication reads correctly even before that migration has been run.
// Anything not recognised returns null rather than guessing.
const TEXT_DOSE_TIME_PATTERNS: { pattern: RegExp; times: string[] }[] = [
  { pattern: /\b(twice|two times|2x|bid)\b/i, times: ['08:00', '20:00'] },
  { pattern: /\b(three times|thrice|3x|tid)\b/i, times: ['08:00', '14:00', '20:00'] },
  { pattern: /\b(four times|4x|qid)\b/i, times: ['08:00', '12:00', '16:00', '20:00'] },
  { pattern: /\b(bedtime|at night|nightly)\b/i, times: ['20:00'] },
  { pattern: /\bmorning\b/i, times: ['08:00'] },
  { pattern: /\b(once|one time|1x|qd|daily)\b/i, times: ['08:00'] },
];

export function inferTimesFromText(text: string | null | undefined): string[] | null {
  if (!text) return null;
  for (const { pattern, times } of TEXT_DOSE_TIME_PATTERNS) {
    if (pattern.test(text)) return times;
  }
  return null;
}

// The dose times a schedule actually resolves to, plus whether that
// resolution is a guess still waiting on a person to confirm it. Three
// cases, in order:
//   1. times already set (either entered directly, or migrated) — used as-is.
//   2. needsTimeReview already recorded (migrated, uninferrable) — no times.
//   3. never touched by the migration at all (schedule predates this
//      feature and Ben hasn't run 20260812020000 yet) — infer from `text`
//      on the fly so the app behaves the same either way.
export function effectiveSchedule(schedule: MedicationSchedule | null): {
  times: string[];
  needsTimeReview: boolean;
} {
  if (schedule?.times && schedule.times.length > 0) {
    return { times: schedule.times, needsTimeReview: !!schedule.needsTimeReview };
  }
  if (schedule?.needsTimeReview !== undefined) {
    return { times: [], needsTimeReview: schedule.needsTimeReview };
  }
  if (schedule?.text) {
    const inferred = inferTimesFromText(schedule.text);
    if (inferred) return { times: inferred, needsTimeReview: false };
    return { times: [], needsTimeReview: true };
  }
  return { times: [], needsTimeReview: false };
}

// The dose slots a schedule expects per due day — one per entry in `times`,
// or a single `null` ("anytime") slot when no times are set. `null` is a
// real, common case (most medications never get specific times), not an
// error state.
export type DoseSlot = string | null;

export function doseSlots(schedule: MedicationSchedule | null): DoseSlot[] {
  const { times } = effectiveSchedule(schedule);
  return times.length > 0 ? times : [null];
}

export function formatSlotLabel(slot: DoseSlot): string {
  return slot ? formatTimeLabel(slot) : 'Anytime';
}
