// medication.schedule is a jsonb column. Structured shape:
//   { text?: string, frequency?: 'daily' | 'weekly', days?: number[] }
// where days uses JS Date#getDay numbering (0 = Sunday … 6 = Saturday) and
// only applies when frequency is 'weekly'. Rows written before frequency
// existed hold just { text } — those are treated as due every day, matching
// the app's old behavior.

export type MedicationFrequency = 'daily' | 'weekly';

export type MedicationSchedule = {
  text?: string | null;
  frequency?: MedicationFrequency;
  days?: number[];
};

export const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function buildSchedule(fields: {
  scheduleText: string | null;
  frequency: MedicationFrequency;
  days: number[];
}): MedicationSchedule | null {
  const schedule: MedicationSchedule = { frequency: fields.frequency };
  if (fields.scheduleText) schedule.text = fields.scheduleText;
  if (fields.frequency === 'weekly') schedule.days = [...fields.days].sort((a, b) => a - b);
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
