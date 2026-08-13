import { useCallback, useEffect, useMemo, useState } from 'react';

import type { MedicationLogStatus } from '@/hooks/use-medications';
import { MEDICATION_STATUS_LABEL } from '@/lib/care-report';
import { formatClock } from '@/lib/format-time';
import { SEVERITY_LABEL } from '@/lib/severity';
import { supabase } from '@/lib/supabase';

export type Severity = 'low' | 'med' | 'high';

export type CheckInStatus = 'Good' | 'Fair' | 'Concerning' | 'Urgent';

export type HandoffNote = {
  id: string;
  summary: string;
  created_at: string;
  author_name: string;
};

export type IssueFlag = {
  id: string;
  severity: Severity;
  description: string;
  created_at: string;
  raised_by_name: string;
};

export type LastStatus = {
  id: string;
  status: CheckInStatus;
  timestamp: string;
};

// One shift row with no ended_at. Several of these can exist for the same
// patient at once — see refreshActiveShifts.
export type ActiveShift = {
  id: string;
  caretaker_id: string;
  caretaker_name: string;
  started_at: string;
};

// The most recently ended shift for this patient — surfaced so a
// primary_caretaker can correct a mistaken end time or reopen it (Part A #7).
export type EndedShift = {
  id: string;
  caretaker_id: string;
  caretaker_name: string;
  started_at: string;
  ended_at: string;
};

// A sleep/nap session logged to intake_log (type = 'sleep'; see
// supabase/migrations/20260720010000_sleep_intake_log.sql). endedAt is null
// while the session is in progress, mirroring ActiveShift.started_at/
// shift.ended_at — "started, then later ended" — but simpler: no caretaker
// attribution/ownership, just one row that gets an end_time filled in.
export type SleepSession = {
  id: string;
  startedAt: string;
  endedAt: string | null;
  notes: string | null;
};

// A general activity (walk, physical therapy, doctor visit) logged to
// intake_log (type = 'activity'; see
// supabase/migrations/20260729000000_activity_intake_log.sql). Same
// started/ended shape as SleepSession above, plus a free-form `name` — the
// one thing that distinguishes one activity from another. Unlike sleep,
// several can be open at once (the Shift screen lists them all), so these
// are tracked as an array rather than a single "active" row.
export type ActivitySession = {
  id: string;
  name: string;
  startedAt: string;
  endedAt: string | null;
  notes: string | null;
};

// Everything logged since the active shift started, fetched from the same
// tables the Activity Log reads (medication_log, intake_log, issue_flag).
// Rendered live in the "This shift so far" card and reused verbatim as the
// end-of-shift handoff draft, so what the caretaker sees during the shift
// is exactly what the next caretaker inherits.
type ShiftActivity = {
  medications: { id: string; name: string; status: MedicationLogStatus; at: string }[];
  intake: { id: string; type: string; item: string | null; amount: string | null; at: string }[];
  checkIns: { id: string; status: CheckInStatus; at: string }[];
  sleep: { id: string; startedAt: string; endedAt: string | null }[];
  activities: { id: string; name: string; startedAt: string; endedAt: string | null }[];
  // Full rows rather than the bare count this used to keep: the summary line
  // only ever needed "3 flags raised", but the expanded view (see
  // shiftEntries) has to be able to say which three.
  flags: { id: string; severity: Severity; description: string; at: string }[];
};

const EMPTY_SHIFT_ACTIVITY: ShiftActivity = {
  medications: [],
  intake: [],
  checkIns: [],
  sleep: [],
  activities: [],
  flags: [],
};

// One logged event, resolved for display. The expanded "This shift so far"
// view renders these — every one of them, in the order they happened, with
// nothing capped. Contrast buildShiftSummary below, which compresses the
// same data into a few lines and (for the on-screen card) truncates it.
export type ShiftEntry = {
  id: string;
  kind: 'medication' | 'intake' | 'checkIn' | 'sleep' | 'activity' | 'flag';
  at: string;
  title: string;
  detail: string | null;
};

// The whole shift as a flat, chronological list. Built from exactly the
// same ShiftActivity the summary is built from, so the expanded view can
// never show something the card is unaware of — it just stops leaving
// things out.
function buildShiftEntries(activity: ShiftActivity): ShiftEntry[] {
  const entries: ShiftEntry[] = [
    ...activity.medications.map((m) => ({
      id: `med-${m.id}`,
      kind: 'medication' as const,
      at: m.at,
      title: m.name,
      detail: MEDICATION_STATUS_LABEL[m.status],
    })),
    ...activity.intake.map((i) => {
      const amount = i.amount ? INTAKE_AMOUNT_LABEL[i.amount] ?? i.amount : null;
      const typeLabel = i.type === 'food' ? 'Food' : 'Fluid';
      return {
        id: `intake-${i.id}`,
        kind: 'intake' as const,
        at: i.at,
        title: i.item?.trim() || typeLabel,
        detail: [i.item ? typeLabel : null, amount].filter(Boolean).join(' · ') || null,
      };
    }),
    ...activity.checkIns.map((c) => ({
      id: `check-${c.id}`,
      kind: 'checkIn' as const,
      at: c.at,
      title: 'Checked in',
      detail: c.status,
    })),
    ...activity.sleep.map((s) => ({
      id: `sleep-${s.id}`,
      kind: 'sleep' as const,
      at: s.startedAt,
      title: 'Sleep',
      detail: s.endedAt
        ? `${formatClock(s.startedAt)}–${formatClock(s.endedAt)}`
        : `from ${formatClock(s.startedAt)} · ongoing`,
    })),
    ...activity.activities.map((a) => ({
      id: `activity-${a.id}`,
      kind: 'activity' as const,
      at: a.startedAt,
      title: a.name,
      detail: a.endedAt
        ? `${formatClock(a.startedAt)}–${formatClock(a.endedAt)}`
        : `from ${formatClock(a.startedAt)} · ongoing`,
    })),
    ...activity.flags.map((f) => ({
      id: `flag-${f.id}`,
      kind: 'flag' as const,
      at: f.at,
      title: f.description,
      detail: `${SEVERITY_LABEL[f.severity]} severity`,
    })),
  ];
  return entries.sort((a, b) => a.at.localeCompare(b.at));
}

// Lowercase on purpose (unlike lib/care-report.ts's own copy of this map) —
// these feed mid-sentence into buildShiftSummary below ("Soup — most"),
// where a capital would read oddly.
const INTAKE_AMOUNT_LABEL: Record<string, string> = {
  all: 'all',
  most: 'most',
  some: 'some',
  none: 'none',
  few_sips: 'a few sips',
  partial_cup: 'a partial cup',
  full_cup: 'a full cup',
  multiple_cups: 'multiple cups',
};

// Shown on the live "This shift so far" card so a very long shift doesn't
// grow the card unbounded (see FlagsList's COLLAPSED_COUNT and the Activity
// Log's LOG_PAGE_SIZE for the same idea applied elsewhere). Deliberately NOT
// applied to the handoff-note draft (see buildShiftSummary's `cap` param) —
// the outgoing handoff note must keep full fidelity for the next caretaker.
const SHIFT_SUMMARY_DISPLAY_CAP = 8;

// items is stored oldest-first, so the most recent `cap` entries are the
// last `cap` elements.
function capRecent<T>(items: T[], cap: number | undefined): { items: T[]; omitted: number } {
  if (!cap || items.length <= cap) return { items, omitted: 0 };
  return { items: items.slice(-cap), omitted: items.length - cap };
}

function omittedNote(omitted: number): string {
  return omitted > 0 ? `${omitted} earlier not shown; ` : '';
}

// `cap`, when set, truncates medications/intake/sleep to the most recent N
// entries each (with a note) for on-screen display. Left unset, this builds
// the full, untruncated text used for the actual handoff note.
function buildShiftSummary(activity: ShiftActivity, { cap }: { cap?: number } = {}): string {
  const lines: string[] = [];
  const medications = capRecent(activity.medications, cap);
  if (medications.items.length > 0) {
    lines.push(
      'Meds: ' +
        omittedNote(medications.omitted) +
        medications.items
          .map((m) => `${m.name} ${m.status} (${formatClock(m.at)})`)
          .join('; ') +
        '.'
    );
  }
  const intake = capRecent(activity.intake, cap);
  if (intake.items.length > 0) {
    lines.push(
      'Intake: ' +
        omittedNote(intake.omitted) +
        intake.items
          .map((i) => {
            const amount = i.amount ? INTAKE_AMOUNT_LABEL[i.amount] ?? i.amount : null;
            // The item when it was named ("soup — most"), the food/fluid
            // type when it wasn't, so the next caretaker reads what was
            // actually taken rather than a category.
            const what = i.item?.trim() || i.type;
            return `${what}${amount ? ` — ${amount}` : ''} (${formatClock(i.at)})`;
          })
          .join('; ') +
        '.'
    );
  }
  if (activity.checkIns.length > 0) {
    const last = activity.checkIns[activity.checkIns.length - 1];
    lines.push(`Checked in as ${last.status} at ${formatClock(last.at)}.`);
  }
  const sleep = capRecent(activity.sleep, cap);
  if (sleep.items.length > 0) {
    lines.push(
      'Sleep: ' +
        omittedNote(sleep.omitted) +
        sleep.items
          .map((s) => `${formatClock(s.startedAt)}–${s.endedAt ? formatClock(s.endedAt) : 'ongoing'}`)
          .join('; ') +
        '.'
    );
  }
  const activities = capRecent(activity.activities, cap);
  if (activities.items.length > 0) {
    lines.push(
      'Activities: ' +
        omittedNote(activities.omitted) +
        activities.items
          .map(
            (a) =>
              `${a.name} ${formatClock(a.startedAt)}–${a.endedAt ? formatClock(a.endedAt) : 'ongoing'}`
          )
          .join('; ') +
        '.'
    );
  }
  if (activity.flags.length > 0) {
    lines.push(`${activity.flags.length} flag${activity.flags.length === 1 ? '' : 's'} raised.`);
  }
  if (lines.length === 0) return 'No activity logged this shift.';
  return lines.join('\n');
}

export function useShiftScreen(patientId: string | null, userId: string | null) {
  const [loading, setLoading] = useState(true);
  const [handoffNote, setHandoffNote] = useState<HandoffNote | null>(null);
  const [openFlags, setOpenFlags] = useState<IssueFlag[]>([]);
  const [lastStatus, setLastStatus] = useState<LastStatus | null>(null);
  const [activeShifts, setActiveShifts] = useState<ActiveShift[]>([]);
  const [lastEndedShift, setLastEndedShift] = useState<EndedShift | null>(null);
  const [activeSleep, setActiveSleep] = useState<SleepSession | null>(null);
  const [activeActivities, setActiveActivities] = useState<ActivitySession[]>([]);
  const [shiftActivity, setShiftActivity] = useState<ShiftActivity>(EMPTY_SHIFT_ACTIVITY);

  const refreshHandoffNote = useCallback(async () => {
    if (!patientId) return;
    const { data } = await supabase
      .from('handoff_note')
      .select('id, summary, created_at, author:author_id(name)')
      .eq('patient_id', patientId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (data) {
      const author = Array.isArray(data.author) ? data.author[0] : data.author;
      setHandoffNote({
        id: data.id,
        summary: data.summary,
        created_at: data.created_at,
        author_name: author?.name ?? 'Unknown',
      });
    } else {
      setHandoffNote(null);
    }
  }, [patientId]);

  const refreshFlags = useCallback(async () => {
    if (!patientId) return;
    const { data } = await supabase
      .from('issue_flag')
      .select('id, severity, description, created_at, raised_by(name)')
      .eq('patient_id', patientId)
      .eq('status', 'open')
      .order('created_at', { ascending: false });
    setOpenFlags(
      (data ?? []).map((f) => {
        const raisedBy = Array.isArray(f.raised_by) ? f.raised_by[0] : f.raised_by;
        return {
          id: f.id,
          severity: f.severity,
          description: f.description,
          created_at: f.created_at,
          raised_by_name: raisedBy?.name ?? 'Unknown',
        };
      })
    );
  }, [patientId]);

  const refreshLastStatus = useCallback(async () => {
    if (!patientId) return;
    const { data } = await supabase
      .from('intake_log')
      .select('id, timestamp, amount')
      .eq('patient_id', patientId)
      .eq('type', 'status_check')
      .order('timestamp', { ascending: false })
      .limit(1)
      .maybeSingle();
    setLastStatus(
      data ? { id: data.id, status: data.amount as CheckInStatus, timestamp: data.timestamp } : null
    );
  }, [patientId]);

  // Every open shift on this patient, not just the newest one. Overlapping
  // shifts are allowed on purpose: two caretakers genuinely can be on at the
  // same time (a handover hour, a family member sitting in), and — the reason
  // this changed — one person forgetting to end their shift used to lock
  // everyone else, including the primary_caretaker, out of starting one. The
  // screen surfaces who else is on rather than blocking.
  const refreshActiveShifts = useCallback(async () => {
    if (!patientId) return;
    const { data } = await supabase
      .from('shift')
      .select('id, caretaker_id, started_at, caretaker:caretaker_id(name)')
      .eq('patient_id', patientId)
      .is('ended_at', null)
      .order('started_at', { ascending: false });
    setActiveShifts(
      (data ?? []).map((row) => {
        const caretaker = Array.isArray(row.caretaker) ? row.caretaker[0] : row.caretaker;
        return {
          id: row.id,
          caretaker_id: row.caretaker_id,
          started_at: row.started_at,
          caretaker_name: caretaker?.name ?? 'Unknown',
        };
      })
    );
  }, [patientId]);

  // My own open shift (at most one — startShift refuses a second), and
  // everyone else's. Splitting here keeps every consumer below from having to
  // re-derive "is this mine".
  const myShift = useMemo(
    () => (userId ? activeShifts.find((s) => s.caretaker_id === userId) ?? null : null),
    [activeShifts, userId]
  );
  const otherActiveShifts = useMemo(
    () => activeShifts.filter((s) => s.caretaker_id !== userId),
    [activeShifts, userId]
  );

  const refreshLastEndedShift = useCallback(async () => {
    if (!patientId) return;
    const { data } = await supabase
      .from('shift')
      .select('id, caretaker_id, started_at, ended_at, caretaker:caretaker_id(name)')
      .eq('patient_id', patientId)
      .not('ended_at', 'is', null)
      .order('ended_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (data) {
      const caretaker = Array.isArray(data.caretaker) ? data.caretaker[0] : data.caretaker;
      setLastEndedShift({
        id: data.id,
        caretaker_id: data.caretaker_id,
        caretaker_name: caretaker?.name ?? 'Unknown',
        started_at: data.started_at,
        ended_at: data.ended_at,
      });
    } else {
      setLastEndedShift(null);
    }
  }, [patientId]);

  // Not scoped to the active shift the way refreshShiftActivity is — a nap
  // can start on one caretaker's shift and end on the next one's, so "is
  // there a sleep session in progress" is tracked independently of who's
  // currently on shift.
  const refreshActiveSleep = useCallback(async () => {
    if (!patientId) return;
    const { data } = await supabase
      .from('intake_log')
      .select('id, timestamp, end_time, detail')
      .eq('patient_id', patientId)
      .eq('type', 'sleep')
      .is('end_time', null)
      .order('timestamp', { ascending: false })
      .limit(1)
      .maybeSingle();
    setActiveSleep(
      data ? { id: data.id, startedAt: data.timestamp, endedAt: data.end_time, notes: data.detail } : null
    );
  }, [patientId]);

  // Activities in progress — an open-ended walk or outing that was started
  // but never ended. Like refreshActiveSleep above this deliberately isn't
  // scoped to the current shift (an activity can outlast the shift it
  // started on), but unlike sleep it returns every open row: nothing stops
  // a caretaker from having, say, a visit and a therapy session open at
  // once, and an activity silently dropping off the screen because another
  // one started is exactly the forgetting this is meant to prevent.
  const refreshActiveActivities = useCallback(async () => {
    if (!patientId) return;
    const { data } = await supabase
      .from('intake_log')
      .select('id, timestamp, end_time, amount, detail')
      .eq('patient_id', patientId)
      .eq('type', 'activity')
      .is('end_time', null)
      .order('timestamp', { ascending: false });
    setActiveActivities(
      (data ?? []).map((row) => ({
        id: row.id,
        name: row.amount ?? 'Activity',
        startedAt: row.timestamp,
        endedAt: row.end_time,
        notes: row.detail,
      }))
    );
  }, [patientId]);

  // Scoped to *my* shift's start time, not to the earliest of all the
  // overlapping shifts. "This shift so far" answers "what have I got to hand
  // over" — it feeds draftHandoffSummary verbatim — so merging in a
  // co-worker's window would make a caretaker's own handoff note claim work
  // they didn't do and stretch back before they arrived. The patient-wide
  // view of everything that happened, whoever logged it, is the Activity Log.
  // (Entries logged by someone else during my shift still appear here: the
  // queries filter on time, not on logged_by — which is right, since anything
  // logged while I was on is part of what I'm handing over.)
  const refreshShiftActivity = useCallback(async () => {
    if (!patientId || !myShift) {
      setShiftActivity(EMPTY_SHIFT_ACTIVITY);
      return;
    }
    const since = myShift.started_at;
    const [medLogs, intakeLogs, flags] = await Promise.all([
      supabase
        .from('medication_log')
        .select('id, status, administered_time, medication:medication_id(name)')
        .eq('patient_id', patientId)
        .gte('administered_time', since)
        .order('administered_time', { ascending: true }),
      supabase
        .from('intake_log')
        .select('id, type, amount, item, timestamp, end_time')
        .eq('patient_id', patientId)
        .gte('timestamp', since)
        .order('timestamp', { ascending: true }),
      supabase
        .from('issue_flag')
        .select('id, severity, description, created_at')
        .eq('patient_id', patientId)
        .gte('created_at', since)
        .order('created_at', { ascending: true }),
    ]);

    const intakeRows = intakeLogs.data ?? [];
    setShiftActivity({
      medications: (medLogs.data ?? []).map((row) => {
        const medication = Array.isArray(row.medication) ? row.medication[0] : row.medication;
        return {
          id: row.id,
          name: medication?.name ?? 'Medication',
          status: row.status as MedicationLogStatus,
          at: row.administered_time ?? since,
        };
      }),
      intake: intakeRows
        .filter((row) => row.type === 'food' || row.type === 'fluid')
        .map((row) => ({
          id: row.id,
          type: row.type,
          item: row.item,
          amount: row.amount,
          at: row.timestamp,
        })),
      checkIns: intakeRows
        .filter((row) => row.type === 'status_check')
        .map((row) => ({ id: row.id, status: row.amount as CheckInStatus, at: row.timestamp })),
      sleep: intakeRows
        .filter((row) => row.type === 'sleep')
        .map((row) => ({ id: row.id, startedAt: row.timestamp, endedAt: row.end_time })),
      activities: intakeRows
        .filter((row) => row.type === 'activity')
        .map((row) => ({
          id: row.id,
          name: row.amount ?? 'Activity',
          startedAt: row.timestamp,
          endedAt: row.end_time,
        })),
      flags: (flags.data ?? []).map((row) => ({
        id: row.id,
        severity: row.severity as Severity,
        description: row.description,
        at: row.created_at,
      })),
    });
  }, [patientId, myShift]);

  useEffect(() => {
    refreshShiftActivity();
  }, [refreshShiftActivity]);

  const refreshAll = useCallback(
    () =>
      Promise.all([
        refreshHandoffNote(),
        refreshFlags(),
        refreshLastStatus(),
        refreshActiveShifts(),
        refreshActiveSleep(),
        refreshActiveActivities(),
        refreshLastEndedShift(),
      ]),
    [
      refreshHandoffNote,
      refreshFlags,
      refreshLastStatus,
      refreshActiveShifts,
      refreshActiveSleep,
      refreshActiveActivities,
      refreshLastEndedShift,
    ]
  );

  useEffect(() => {
    if (!patientId) return;
    setLoading(true);
    refreshAll().finally(() => setLoading(false));
  }, [patientId, refreshAll]);

  // Someone else already being on shift is not a blocker (see
  // refreshActiveShifts); starting a *second* shift for myself is, since
  // that would double-count my own hours and give me two rows to end.
  const startShift = useCallback(async () => {
    if (!patientId || !userId) return { error: 'Not ready yet' };
    if (myShift) return { error: 'You already have a shift running' };
    const { error } = await supabase
      .from('shift')
      .insert({ patient_id: patientId, caretaker_id: userId });
    if (error) return { error: error.message };
    await refreshActiveShifts();
    return { error: null };
  }, [patientId, userId, myShift, refreshActiveShifts]);

  const draftHandoffSummary = useCallback(() => buildShiftSummary(shiftActivity), [shiftActivity]);

  // Everything logged this shift, uncapped — what the "This shift so far"
  // card shows once it's expanded. Empty when I'm not on shift, matching
  // shiftSummary below.
  const shiftEntries = useMemo(
    () => (myShift ? buildShiftEntries(shiftActivity) : []),
    [myShift, shiftActivity]
  );

  // `item` is what was eaten or drunk ("Water", "Soup") and `amount` is how
  // much of it — two different facts, stored in two columns, so a report can
  // put each in its own place. Optional: an intake logged without naming the
  // item is still a valid intake.
  const logIntake = useCallback(
    async (type: 'food' | 'fluid', amount: string, item?: string, notes?: string) => {
      if (!patientId || !userId) return { error: 'Not ready yet' };
      const { error } = await supabase.from('intake_log').insert({
        patient_id: patientId,
        logged_by: userId,
        type,
        amount,
        item: item?.trim() || null,
        detail: notes?.trim() || null,
      });
      if (error) return { error: error.message };
      await refreshShiftActivity();
      return { error: null };
    },
    [patientId, userId, refreshShiftActivity]
  );

  // Returns the new row's id (not just success/failure) so a Concerning/
  // Urgent check-in can link the flag it raises back to this check-in via
  // issue_flag.source_status_check_id — see raiseFlag below and
  // CheckInSheet's onConfirm handler in components/shift/shift-control.tsx.
  const logStatusCheck = useCallback(
    async (status: CheckInStatus, notes?: string) => {
      if (!patientId || !userId) return { error: 'Not ready yet', id: null };
      const { data, error } = await supabase
        .from('intake_log')
        .insert({
          patient_id: patientId,
          logged_by: userId,
          type: 'status_check',
          amount: status,
          detail: notes?.trim() || null,
        })
        .select('id')
        .single();
      if (error) return { error: error.message, id: null };
      await Promise.all([refreshLastStatus(), refreshShiftActivity()]);
      return { error: null, id: data.id as string };
    },
    [patientId, userId, refreshLastStatus, refreshShiftActivity]
  );

  // Starts an in-progress session (endedAt left null) — used when logging
  // "asleep now". startIso defaults to the caller passing new Date() but is
  // taken as a param so a caretaker can backdate a start time they missed.
  const startSleep = useCallback(
    async (startIso: string, notes?: string) => {
      if (!patientId || !userId) return { error: 'Not ready yet' };
      const { error } = await supabase.from('intake_log').insert({
        patient_id: patientId,
        logged_by: userId,
        type: 'sleep',
        timestamp: startIso,
        detail: notes?.trim() || null,
      });
      if (error) return { error: error.message };
      await Promise.all([refreshActiveSleep(), refreshShiftActivity()]);
      return { error: null };
    },
    [patientId, userId, refreshActiveSleep, refreshShiftActivity]
  );

  // Closes out the in-progress session tracked in activeSleep.
  const endSleep = useCallback(
    async (endIso: string, notes?: string) => {
      if (!activeSleep) return { error: 'No sleep session in progress' };
      const { error } = await supabase
        .from('intake_log')
        .update({ end_time: endIso, detail: notes?.trim() || activeSleep.notes })
        .eq('id', activeSleep.id);
      if (error) return { error: error.message };
      await Promise.all([refreshActiveSleep(), refreshShiftActivity()]);
      return { error: null };
    },
    [activeSleep, refreshActiveSleep, refreshShiftActivity]
  );

  // Logs a nap that's already over — both times known up front, so this
  // inserts one complete row rather than start-then-end.
  const logCompletedSleep = useCallback(
    async (startIso: string, endIso: string, notes?: string) => {
      if (!patientId || !userId) return { error: 'Not ready yet' };
      const { error } = await supabase.from('intake_log').insert({
        patient_id: patientId,
        logged_by: userId,
        type: 'sleep',
        timestamp: startIso,
        end_time: endIso,
        detail: notes?.trim() || null,
      });
      if (error) return { error: error.message };
      await refreshShiftActivity();
      return { error: null };
    },
    [patientId, userId, refreshShiftActivity]
  );

  // Starts an open-ended activity (end_time left null) — "on a walk right
  // now". The name lands in `amount`, the slot every intake_log type uses
  // for its own label (see the migration's column notes).
  const startActivity = useCallback(
    async (name: string, startIso: string, notes?: string) => {
      if (!patientId || !userId) return { error: 'Not ready yet' };
      const trimmedName = name.trim();
      if (!trimmedName) return { error: 'Activity name is required' };
      const { error } = await supabase.from('intake_log').insert({
        patient_id: patientId,
        logged_by: userId,
        type: 'activity',
        timestamp: startIso,
        amount: trimmedName,
        detail: notes?.trim() || null,
      });
      if (error) return { error: error.message };
      await Promise.all([refreshActiveActivities(), refreshShiftActivity()]);
      return { error: null };
    },
    [patientId, userId, refreshActiveActivities, refreshShiftActivity]
  );

  // Closes out one of the in-progress activities. Takes the session rather
  // than reading a single `activeActivity` (as endSleep does) because
  // several can be open at once.
  const endActivity = useCallback(
    async (activity: ActivitySession, endIso: string, notes?: string) => {
      const { error } = await supabase
        .from('intake_log')
        .update({ end_time: endIso, detail: notes?.trim() || activity.notes })
        .eq('id', activity.id);
      if (error) return { error: error.message };
      await Promise.all([refreshActiveActivities(), refreshShiftActivity()]);
      return { error: null };
    },
    [refreshActiveActivities, refreshShiftActivity]
  );

  // Logs an activity that's already over — both times known up front, so
  // one complete row rather than start-then-end.
  const logCompletedActivity = useCallback(
    async (name: string, startIso: string, endIso: string, notes?: string) => {
      if (!patientId || !userId) return { error: 'Not ready yet' };
      const trimmedName = name.trim();
      if (!trimmedName) return { error: 'Activity name is required' };
      const { error } = await supabase.from('intake_log').insert({
        patient_id: patientId,
        logged_by: userId,
        type: 'activity',
        timestamp: startIso,
        end_time: endIso,
        amount: trimmedName,
        detail: notes?.trim() || null,
      });
      if (error) return { error: error.message };
      await refreshShiftActivity();
      return { error: null };
    },
    [patientId, userId, refreshShiftActivity]
  );

  // sourceStatusCheckId links this flag back to the check-in that raised it
  // (issue_flag.source_status_check_id — see 20260723020000_issue_flag_
  // source_status_check.sql), so the Activity Log can render the two as one
  // merged entry instead of two unrelated ones. Left undefined for flags
  // raised directly (not via a check-in).
  const raiseFlag = useCallback(
    async (severity: Severity, description: string, sourceStatusCheckId?: string) => {
      if (!patientId || !userId) return { error: 'Not ready yet' };
      const { error } = await supabase.from('issue_flag').insert({
        patient_id: patientId,
        raised_by: userId,
        severity,
        description,
        source_status_check_id: sourceStatusCheckId ?? null,
      });
      if (error) return { error: error.message };
      await Promise.all([refreshFlags(), refreshShiftActivity()]);
      return { error: null };
    },
    [patientId, userId, refreshFlags, refreshShiftActivity]
  );

  // Corrects the end time of the last ended shift — for when the shift was
  // ended correctly but at the wrong time. Reopening a shift entirely was
  // removed as a half-built, confusing option; this is the only correction
  // offered.
  const correctShiftEndTime = useCallback(
    async (newEndIso: string) => {
      if (!lastEndedShift) return { error: 'No ended shift to correct' };
      const { error } = await supabase
        .from('shift')
        .update({ ended_at: newEndIso })
        .eq('id', lastEndedShift.id);
      if (error) return { error: error.message };
      await refreshLastEndedShift();
      return { error: null };
    },
    [lastEndedShift, refreshLastEndedShift]
  );

  // Ends my own shift only — never anyone else's, even when several overlap
  // (RLS enforces the same rule for non-primary caretakers).
  const endShift = useCallback(
    async (summary: string) => {
      if (!patientId || !userId || !myShift) return { error: 'No active shift' };
      const { error: noteError } = await supabase.from('handoff_note').insert({
        patient_id: patientId,
        shift_id: myShift.id,
        author_id: userId,
        summary,
      });
      if (noteError) return { error: noteError.message };

      const { error: shiftError } = await supabase
        .from('shift')
        .update({ ended_at: new Date().toISOString() })
        .eq('id', myShift.id);
      if (shiftError) return { error: shiftError.message };

      await Promise.all([refreshActiveShifts(), refreshHandoffNote(), refreshLastEndedShift()]);
      return { error: null };
    },
    [patientId, userId, myShift, refreshActiveShifts, refreshHandoffNote, refreshLastEndedShift]
  );

  return {
    loading,
    handoffNote,
    openFlags,
    lastStatus,
    myShift,
    otherActiveShifts,
    activeSleep,
    activeActivities,
    lastEndedShift,
    isMyShift: !!myShift,
    shiftSummary: myShift ? buildShiftSummary(shiftActivity, { cap: SHIFT_SUMMARY_DISPLAY_CAP }) : null,
    shiftEntries,
    refreshAll,
    refreshShiftActivity,
    startShift,
    endShift,
    draftHandoffSummary,
    logIntake,
    logStatusCheck,
    raiseFlag,
    startSleep,
    endSleep,
    logCompletedSleep,
    startActivity,
    endActivity,
    logCompletedActivity,
    correctShiftEndTime,
  };
}
