import { supabase } from '@/lib/supabase';
import { parseConditions } from '@/lib/conditions';
import type { CheckInStatus, Severity } from '@/hooks/use-shift-screen';
import type { MedicationLogStatus } from '@/hooks/use-medications';
import type { Patient } from '@/hooks/use-patient';
import { formatDuration } from '@/lib/format-time';

// A shift or a day, assembled into something a person outside the app can
// read: the family member who doesn't have the app, the doctor at Thursday's
// appointment. The shape is deliberately flat and already-resolved — names
// instead of ids, labels instead of enum values — because two very different
// renderers consume it (the on-screen preview and the printable HTML) and
// neither should be re-deriving what a 'med' severity is called.

export type ReportKind = 'shift' | 'day';

export type ReportTarget =
  | { kind: 'shift'; shiftId: string }
  | { kind: 'day'; dayIso: string };

export type ReportMedication = {
  name: string;
  dosage: string | null;
  status: MedicationLogStatus;
  at: string;
  notes: string | null;
  actor: string;
};

export type ReportIntake = {
  type: 'food' | 'fluid';
  // What it was ("Water", "Soup") — intake_log.item, separate from the
  // portion in `amount`. Null on entries logged before the item field
  // existed, and on ones logged without naming it.
  item: string | null;
  amount: string | null;
  at: string;
  notes: string | null;
  actor: string;
};

export type ReportSession = {
  name: string | null;
  startedAt: string;
  endedAt: string | null;
  notes: string | null;
  actor: string;
};

export type ReportCheckIn = {
  status: CheckInStatus;
  at: string;
  notes: string | null;
  actor: string;
};

export type ReportFlag = {
  severity: Severity;
  description: string;
  status: 'open' | 'resolved';
  at: string;
  actor: string;
};

export type ReportHandoff = {
  summary: string;
  at: string;
  author: string;
};

export type ReportCoverage = {
  caretaker: string;
  startedAt: string;
  endedAt: string | null;
};

export type CareReport = {
  kind: ReportKind;
  title: string;
  // "Mon, Aug 11 · 8:00 AM – 4:00 PM" / "Monday, August 11, 2026".
  periodLabel: string;
  startIso: string;
  endIso: string;
  patient: {
    name: string;
    dob: string | null;
    sex: string | null;
    conditions: string[];
    emergencyContact: string | null;
    doctor: string | null;
  };
  coverage: ReportCoverage[];
  medications: ReportMedication[];
  intake: ReportIntake[];
  sleep: ReportSession[];
  activities: ReportSession[];
  checkIns: ReportCheckIn[];
  flags: ReportFlag[];
  handoffNotes: ReportHandoff[];
  lastSeenWell: { at: string; actor: string }[];
  generatedAt: string;
  generatedBy: string;
};

export const MEDICATION_STATUS_LABEL: Record<MedicationLogStatus, string> = {
  given: 'Given',
  missed: 'Missed',
  refused: 'Refused',
};

// Food's amount scale (all/most/some/none) and fluid's own (a few sips
// through multiple cups — a cup count reads more usefully for drinking than
// a fraction of an unspecified serving) share one lookup since both are
// stored in intake_log.amount as plain text and rendered wherever an intake
// entry is shown (this report, the Activity Log, "This shift so far").
export const INTAKE_AMOUNT_LABEL: Record<string, string> = {
  all: 'All',
  most: 'Most',
  some: 'Some',
  none: 'None',
  few_sips: 'A few sips',
  partial_cup: 'Partial cup',
  full_cup: 'Full cup',
  multiple_cups: 'Multiple cups',
};

type NamedRow = { name: string } | { name: string }[] | null;

function personName(value: NamedRow): string {
  const row = Array.isArray(value) ? value[0] : value;
  return row?.name ?? 'Unknown';
}

function contactLine(name: string | null, phone: string | null): string | null {
  const parts = [name, phone].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : null;
}

export function formatReportClock(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

export function formatReportDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

// A session's length, or "in progress" while it's still open. Shared by both
// renderers so a nap reads the same on screen and on paper.
export function formatSessionLength(session: ReportSession): string {
  if (!session.endedAt) return 'in progress';
  return formatDuration(session.startedAt, new Date(session.endedAt));
}

// The one-line counts that head the report. Derived rather than stored so it
// can never disagree with the sections underneath it.
export function reportTotals(report: CareReport) {
  const given = report.medications.filter((m) => m.status === 'given').length;
  const missed = report.medications.filter((m) => m.status !== 'given').length;
  const sleepMinutes = report.sleep.reduce((total, session) => {
    if (!session.endedAt) return total;
    return (
      total +
      Math.max(
        0,
        Math.round(
          (new Date(session.endedAt).getTime() - new Date(session.startedAt).getTime()) / 60000
        )
      )
    );
  }, 0);
  return {
    given,
    missed,
    intake: report.intake.length,
    activities: report.activities.length,
    checkIns: report.checkIns.length,
    flags: report.flags.length,
    sleepMinutes,
    sleepLabel:
      sleepMinutes === 0
        ? '—'
        : sleepMinutes < 60
          ? `${sleepMinutes}m`
          : `${Math.floor(sleepMinutes / 60)}h ${sleepMinutes % 60}m`.replace(' 0m', ''),
  };
}

// True when nothing at all was logged in the window — worth saying out loud
// on the report rather than printing six empty headings.
export function reportIsEmpty(report: CareReport): boolean {
  return (
    report.medications.length === 0 &&
    report.intake.length === 0 &&
    report.sleep.length === 0 &&
    report.activities.length === 0 &&
    report.checkIns.length === 0 &&
    report.flags.length === 0 &&
    report.handoffNotes.length === 0 &&
    report.lastSeenWell.length === 0
  );
}

export function startOfDayIso(day: Date): string {
  const start = new Date(day);
  start.setHours(0, 0, 0, 0);
  return start.toISOString();
}

// One shift the report can be run for. Ended shifts and the one running now
// both qualify — a mid-shift report is exactly what someone leaving for an
// appointment wants.
export type ReportableShift = {
  id: string;
  caretakerName: string;
  startedAt: string;
  endedAt: string | null;
};

export async function fetchReportableShifts(
  patientId: string,
  limit = 20
): Promise<{ shifts: ReportableShift[]; error: string | null }> {
  const { data, error } = await supabase
    .from('shift')
    .select('id, started_at, ended_at, caretaker:caretaker_id(name)')
    .eq('patient_id', patientId)
    .order('started_at', { ascending: false })
    .limit(limit);
  if (error) return { shifts: [], error: error.message };
  return {
    shifts: (data ?? []).map((row) => ({
      id: row.id,
      caretakerName: personName(row.caretaker as NamedRow),
      startedAt: row.started_at,
      endedAt: row.ended_at,
    })),
    error: null,
  };
}

// Everything logged in one window, whoever logged it. Deliberately not scoped
// by author even for a shift report: a family member logging a meal while the
// caretaker was on duty is part of that shift's record, and a report that
// quietly dropped it would be wrong in the direction that matters.
export async function fetchCareReport(
  patient: Patient,
  target: ReportTarget,
  generatedBy: string
): Promise<{ report: CareReport | null; error: string | null }> {
  let startIso: string;
  let endIso: string;
  let title: string;
  let periodLabel: string;
  let coverage: ReportCoverage[] = [];

  if (target.kind === 'shift') {
    const { data, error } = await supabase
      .from('shift')
      .select('id, started_at, ended_at, caretaker:caretaker_id(name)')
      .eq('id', target.shiftId)
      // Scoped to the patient as well as the id: someone on two care teams
      // must not be able to head a report for one patient with the other's
      // shift, even though RLS would let them read both rows.
      .eq('patient_id', patient.id)
      .maybeSingle();
    if (error) return { report: null, error: error.message };
    if (!data) return { report: null, error: 'That shift is no longer available.' };

    const caretaker = personName(data.caretaker as NamedRow);
    startIso = data.started_at;
    // A shift still running is reported up to the moment the report was
    // generated, which the footer's timestamp then explains.
    endIso = data.ended_at ?? new Date().toISOString();
    title = 'Shift Report';
    periodLabel = `${formatReportDate(startIso)} · ${formatReportClock(startIso)} – ${
      data.ended_at ? formatReportClock(endIso) : 'ongoing'
    }`;
    coverage = [{ caretaker, startedAt: data.started_at, endedAt: data.ended_at }];
  } else {
    const start = new Date(target.dayIso);
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    startIso = start.toISOString();
    endIso = end.toISOString();
    title = 'Daily Report';
    periodLabel = formatReportDate(startIso);

    // Who was on that day, including a shift that started the evening before
    // and ran into it — the overlap test, not a containment one.
    const { data } = await supabase
      .from('shift')
      .select('id, started_at, ended_at, caretaker:caretaker_id(name)')
      .eq('patient_id', patient.id)
      .lt('started_at', endIso)
      // Quoted because a bare timestamp inside or() is parsed as a filter
      // expression, and this one carries dots and a colon.
      .or(`ended_at.is.null,ended_at.gt."${startIso}"`)
      .order('started_at', { ascending: true });
    coverage = (data ?? []).map((row) => ({
      caretaker: personName(row.caretaker as NamedRow),
      startedAt: row.started_at,
      endedAt: row.ended_at,
    }));
  }

  const [medicationLogs, intakeLogs, flags, handoffNotes] = await Promise.all([
    supabase
      .from('medication_log')
      .select(
        'id, status, administered_time, notes, medication:medication_id(name, dosage), administered_by:administered_by(name)'
      )
      .eq('patient_id', patient.id)
      .gte('administered_time', startIso)
      .lt('administered_time', endIso)
      .order('administered_time', { ascending: true }),
    supabase
      .from('intake_log')
      .select('id, type, timestamp, end_time, amount, item, detail, logged_by:logged_by(name)')
      .eq('patient_id', patient.id)
      .gte('timestamp', startIso)
      .lt('timestamp', endIso)
      .order('timestamp', { ascending: true }),
    supabase
      .from('issue_flag')
      .select('id, severity, description, status, created_at, raised_by:raised_by(name)')
      .eq('patient_id', patient.id)
      .gte('created_at', startIso)
      .lt('created_at', endIso)
      .order('created_at', { ascending: true }),
    supabase
      .from('handoff_note')
      .select('id, summary, created_at, author:author_id(name)')
      .eq('patient_id', patient.id)
      .gte('created_at', startIso)
      .lt('created_at', endIso)
      .order('created_at', { ascending: true }),
  ]);

  const firstError =
    medicationLogs.error?.message ??
    intakeLogs.error?.message ??
    flags.error?.message ??
    handoffNotes.error?.message ??
    null;
  if (firstError) return { report: null, error: firstError };

  const intakeRows = intakeLogs.data ?? [];

  const report: CareReport = {
    kind: target.kind,
    title,
    periodLabel,
    startIso,
    endIso,
    patient: {
      name: patient.name,
      dob: patient.dob,
      sex: patient.sex,
      conditions: parseConditions(patient.primary_conditions),
      emergencyContact: contactLine(
        patient.emergency_contact_name,
        patient.emergency_contact_phone
      ),
      doctor: contactLine(patient.primary_doctor_name, patient.primary_doctor_phone),
    },
    coverage,
    medications: (medicationLogs.data ?? []).map((row) => {
      const medication = Array.isArray(row.medication) ? row.medication[0] : row.medication;
      return {
        name: medication?.name ?? 'Medication',
        dosage: medication?.dosage ?? null,
        status: row.status as MedicationLogStatus,
        at: row.administered_time as string,
        notes: row.notes,
        actor: personName(row.administered_by as NamedRow),
      };
    }),
    intake: intakeRows
      .filter((row) => row.type === 'food' || row.type === 'fluid')
      .map((row) => ({
        type: row.type as 'food' | 'fluid',
        item: row.item,
        amount: row.amount,
        at: row.timestamp,
        notes: row.detail,
        actor: personName(row.logged_by as NamedRow),
      })),
    sleep: intakeRows
      .filter((row) => row.type === 'sleep')
      .map((row) => ({
        name: null,
        startedAt: row.timestamp,
        endedAt: row.end_time,
        notes: row.detail,
        actor: personName(row.logged_by as NamedRow),
      })),
    activities: intakeRows
      .filter((row) => row.type === 'activity')
      .map((row) => ({
        name: row.amount ?? 'Activity',
        startedAt: row.timestamp,
        endedAt: row.end_time,
        notes: row.detail,
        actor: personName(row.logged_by as NamedRow),
      })),
    checkIns: intakeRows
      .filter((row) => row.type === 'status_check')
      .map((row) => ({
        status: row.amount as CheckInStatus,
        at: row.timestamp,
        notes: row.detail,
        actor: personName(row.logged_by as NamedRow),
      })),
    lastSeenWell: intakeRows
      .filter((row) => row.type === 'last_known_well')
      .map((row) => ({ at: row.timestamp, actor: personName(row.logged_by as NamedRow) })),
    flags: (flags.data ?? []).map((row) => ({
      severity: row.severity as Severity,
      description: row.description,
      status: row.status as 'open' | 'resolved',
      at: row.created_at,
      actor: personName(row.raised_by as NamedRow),
    })),
    handoffNotes: (handoffNotes.data ?? []).map((row) => ({
      summary: row.summary,
      at: row.created_at,
      author: personName(row.author as NamedRow),
    })),
    generatedAt: new Date().toISOString(),
    generatedBy,
  };

  return { report, error: null };
}
