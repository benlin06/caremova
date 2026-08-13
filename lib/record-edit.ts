import type { IconSymbolName } from '@/components/ui/icon-symbol';
import { parseConditions } from '@/lib/conditions';
import { formatAbsolute, formatDob } from '@/lib/format-time';
import { describeFrequency, formatTimeLabel, type MedicationSchedule } from '@/lib/medication-schedule';
import { SEVERITY_LABEL } from '@/lib/severity';
import type { Severity } from '@/hooks/use-shift-screen';

// How a row of public.record_edit is said out loud. The trigger that writes
// those rows knows nothing about the app's vocabulary — it stores column
// names and raw column values — so all of the translation lives here, next to
// the screen that reads it rather than inside the migration that produces it.

export type RecordEditAction = 'update' | 'delete';

export type RecordEditChange = {
  field: string;
  before: unknown;
  after: unknown;
};

export type RecordEdit = {
  id: string;
  entity: string;
  recordId: string;
  action: RecordEditAction;
  label: string | null;
  changes: RecordEditChange[];
  editorName: string;
  editedAt: string;
};

// What kind of thing was edited, in the words the app uses elsewhere.
const ENTITY_LABEL: Record<string, string> = {
  patient: 'Patient profile',
  medication: 'Medication',
  medication_log: 'Medication log',
  intake_log: 'Care log',
  issue_flag: 'Flag',
  shift: 'Shift',
  scheduled_shift: 'Scheduled shift',
  handoff_note: 'Handoff note',
  patient_membership: 'Care team',
  patient_document: 'Document',
};

const ENTITY_ICON: Record<string, IconSymbolName> = {
  patient: 'person.fill',
  medication: 'pills.fill',
  medication_log: 'pills.fill',
  intake_log: 'drop.fill',
  issue_flag: 'flag.fill',
  shift: 'house.fill',
  scheduled_shift: 'calendar',
  handoff_note: 'doc.text',
  patient_membership: 'person.badge.plus',
  patient_document: 'doc.fill',
};

// Column → the name the app puts on that field in its own UI. Keyed by
// entity first because the same column means different things in different
// tables (intake_log.amount is a portion, an activity's name, or a check-in
// status depending on the row's type).
const FIELD_LABEL: Record<string, Record<string, string>> = {
  patient: {
    name: 'Name',
    dob: 'Date of birth',
    sex: 'Sex',
    primary_conditions: 'Conditions',
    photo_url: 'Photo',
    emergency_contact_name: 'Emergency contact',
    emergency_contact_phone: 'Emergency contact phone',
    primary_doctor_name: 'Primary doctor',
    primary_doctor_phone: 'Primary doctor phone',
    status: 'Archive status',
  },
  medication: {
    name: 'Name',
    dosage: 'Dose',
    schedule: 'Schedule',
    prescriber: 'Prescriber',
    active: 'Active',
  },
  medication_log: {
    status: 'Outcome',
    scheduled_time: 'Scheduled time',
    administered_time: 'Time given',
    notes: 'Notes',
    administered_by: 'Given by',
  },
  intake_log: {
    type: 'Type',
    timestamp: 'Time',
    end_time: 'End time',
    amount: 'Amount',
    detail: 'Notes',
  },
  issue_flag: {
    severity: 'Severity',
    description: 'Detail',
    status: 'Status',
    resolved_by: 'Resolved by',
    resolved_at: 'Resolved at',
  },
  shift: {
    caretaker_id: 'Caretaker',
    started_at: 'Start time',
    ended_at: 'End time',
  },
  scheduled_shift: {
    caretaker_id: 'Claimed by',
    starts_at: 'Start time',
    ends_at: 'End time',
    note: 'Note',
  },
  handoff_note: {
    summary: 'Summary',
  },
  patient_membership: {
    role: 'Role',
    status: 'Membership',
  },
  patient_document: {
    name: 'File',
    mime_type: 'Type',
    size_bytes: 'Size',
  },
};

// Columns whose value is a public."user" id. Rendered as a name, resolved by
// the hook — a uuid tells nobody who claimed the Thursday night slot.
export const PERSON_FIELDS = new Set([
  'administered_by',
  'caretaker_id',
  'resolved_by',
  'logged_by',
  'raised_by',
  'author_id',
  'uploaded_by',
]);

const TIMESTAMP_FIELDS = new Set([
  'timestamp',
  'end_time',
  'administered_time',
  'scheduled_time',
  'started_at',
  'ended_at',
  'starts_at',
  'ends_at',
  'resolved_at',
]);

const ROLE_VALUE_LABEL: Record<string, string> = {
  primary_caretaker: 'Primary caretaker',
  caretaker: 'Caretaker',
  family: 'Family',
  family_admin: 'Family admin',
};

// intake_log's label comes out of the trigger as the row's raw `type` (or the
// activity's name), because that is all the database can say about it without
// knowing the app's vocabulary. This is that vocabulary.
const INTAKE_TYPE_LABEL: Record<string, string> = {
  food: 'Food',
  fluid: 'Fluid',
  sleep: 'Sleep',
  status_check: 'Check-in',
  last_known_well: 'Last seen well',
};

export function entityLabel(entity: string): string {
  return ENTITY_LABEL[entity] ?? humanize(entity);
}

export function entityIcon(entity: string): IconSymbolName {
  return ENTITY_ICON[entity] ?? 'pencil';
}

export function fieldLabel(entity: string, field: string): string {
  return FIELD_LABEL[entity]?.[field] ?? humanize(field);
}

function humanize(value: string): string {
  const spaced = value.replace(/_/g, ' ');
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

// medication.schedule is a jsonb blob; describeFrequency only speaks to the
// weekly case (it returns null for everything else, which is "daily" by the
// app's own reading — see lib/medication-schedule.ts), so the rest of the
// sentence is assembled here.
function describeSchedule(schedule: MedicationSchedule | null): string {
  if (!schedule) return '—';
  const weekly = describeFrequency(schedule);
  const parts = [weekly ? (weekly === 'Weekly' ? 'Weekly' : `Weekly (${weekly})`) : 'Daily'];
  if (schedule.times?.length) parts.push(schedule.times.map(formatTimeLabel).join(', '));
  else if (schedule.needsTimeReview) parts.push('time needs review');
  if (schedule.text) parts.push(schedule.text);
  return parts.join(' · ');
}

function isIsoTimestamp(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value);
}

// One side of a change, as a string. `names` maps user ids to names for the
// person-valued columns; anything it doesn't know about falls back to the raw
// value rather than disappearing.
export function formatValue(
  entity: string,
  field: string,
  value: unknown,
  names: Map<string, string>
): string {
  if (value === null || value === undefined || value === '') return '—';

  if (typeof value === 'boolean') return value ? 'Yes' : 'No';

  if (PERSON_FIELDS.has(field) && typeof value === 'string') {
    return names.get(value) ?? 'Someone no longer on the team';
  }

  if (field === 'schedule' && typeof value === 'object') {
    return describeSchedule(value as MedicationSchedule);
  }

  if (entity === 'patient' && field === 'primary_conditions' && typeof value === 'string') {
    const conditions = parseConditions(value);
    return conditions.length > 0 ? conditions.join(', ') : value;
  }

  if (typeof value === 'string') {
    if (field === 'dob') return formatDob(value);
    if (TIMESTAMP_FIELDS.has(field) && isIsoTimestamp(value)) return formatAbsolute(value);
    if (field === 'severity') return SEVERITY_LABEL[value as Severity] ?? value;
    if (field === 'role') return ROLE_VALUE_LABEL[value] ?? humanize(value);
    if (field === 'type') return INTAKE_TYPE_LABEL[value] ?? humanize(value);
    if (field === 'status') return humanize(value);
    return value;
  }

  if (typeof value === 'number') {
    if (field === 'size_bytes') {
      return value < 1024 * 1024
        ? `${Math.round(value / 1024)} KB`
        : `${(value / (1024 * 1024)).toFixed(1)} MB`;
    }
    return String(value);
  }

  return JSON.stringify(value);
}

// The headline for one entry: "Medication log · Aspirin", or just the entity
// when the trigger had nothing recognisable to name it by.
export function editTitle(edit: RecordEdit): string {
  const base = entityLabel(edit.entity);
  if (!edit.label) return base;
  const label =
    edit.entity === 'intake_log' ? (INTAKE_TYPE_LABEL[edit.label] ?? edit.label) : edit.label;
  return `${base} · ${label}`;
}

// One line per changed column. A delete has no "after" — it reads as what the
// row said when it went, which is the only thing left to say about it.
export function describeChange(
  edit: RecordEdit,
  change: RecordEditChange,
  names: Map<string, string>
): string {
  const label = fieldLabel(edit.entity, change.field);
  const before = formatValue(edit.entity, change.field, change.before, names);
  if (edit.action === 'delete') return `${label}: ${before}`;

  const after = formatValue(edit.entity, change.field, change.after, names);
  // "set to X" rather than "— → X" for a value that was previously empty:
  // closing out a sleep session or resolving a flag fills a blank, and an
  // em-dash on the left of an arrow reads as a deletion.
  if (before === '—') return `${label} set to ${after}`;
  if (after === '—') return `${label} cleared (was ${before})`;
  return `${label}: ${before} → ${after}`;
}
