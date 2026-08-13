import { useCallback, useEffect, useRef, useState } from 'react';

import { formatDuration } from '@/lib/format-time';
import { timeOfDay } from '@/lib/medication-schedule';
import { supabase } from '@/lib/supabase';
import type { MedicationLogStatus } from '@/hooks/use-medications';
import type { Severity } from '@/hooks/use-shift-screen';

export type ActivityLogKind =
  | 'medication'
  | 'intake'
  | 'lkw'
  | 'statusCheck'
  | 'sleep'
  | 'activity'
  | 'flag';

export type ActivityLogEntry = {
  id: string;
  rawId: string;
  kind: ActivityLogKind;
  timestamp: string;
  title: string;
  subtitle: string | null;
  actorName: string;
  severity?: Severity;
  flagStatus?: 'open' | 'resolved';
  // Only set for kind === 'medication' — lets the detail sheet offer a
  // status correction (given/missed/refused) independent of the
  // already-editable timestamp.
  medicationStatus?: MedicationLogStatus;
  // Also medication-only: which medication and dose slot this log belongs
  // to, so the detail sheet can warn when a status edit would conflict with
  // another log for the same medication's same slot on the same day (see
  // findScheduleConflict in log-entry-detail-sheet.tsx).
  medicationId?: string;
  scheduledTime?: string | null;
  // The raw free-text field backing this entry (medication_log.notes /
  // intake_log.detail / issue_flag.description), independent of `subtitle`
  // above — subtitle sometimes composes notes with other fields (e.g.
  // medication's `dosage · notes`), so it isn't safe to edit directly.
  notes: string | null;
};

// Which table/column backs each entry kind, for delete + timestamp-edit
// mutations. issue_flag has no editable timestamp column exposed here.
const TABLE_BY_KIND: Record<ActivityLogKind, { table: string; timestampColumn: string | null }> = {
  medication: { table: 'medication_log', timestampColumn: 'administered_time' },
  intake: { table: 'intake_log', timestampColumn: 'timestamp' },
  lkw: { table: 'intake_log', timestampColumn: 'timestamp' },
  statusCheck: { table: 'intake_log', timestampColumn: 'timestamp' },
  sleep: { table: 'intake_log', timestampColumn: 'timestamp' },
  activity: { table: 'intake_log', timestampColumn: 'timestamp' },
  flag: { table: 'issue_flag', timestampColumn: null },
};

// The free-text column each kind's Notes field reads/writes. issue_flag's
// `description` is NOT NULL (it's the flag's substance, not an optional
// add-on), so updateEntry below stores '' rather than null for that one
// kind — every other kind's column is nullable and stores null for "empty".
const NOTES_COLUMN_BY_KIND: Record<ActivityLogKind, string> = {
  medication: 'notes',
  intake: 'detail',
  lkw: 'detail',
  statusCheck: 'detail',
  sleep: 'detail',
  activity: 'detail',
  flag: 'description',
};

const UNDO_GRACE_PERIOD_MS = 5000;

function sameLocalDay(a: string, b: string): boolean {
  const da = new Date(a);
  const db = new Date(b);
  return (
    da.getFullYear() === db.getFullYear() &&
    da.getMonth() === db.getMonth() &&
    da.getDate() === db.getDate()
  );
}

function doseSlotKey(entry: ActivityLogEntry): string {
  return entry.scheduledTime ? timeOfDay(entry.scheduledTime) : 'anytime';
}

// Finds another medication log entry for the same medication, the same dose
// slot, and the same calendar day as `entry` whose status would conflict
// with `newStatus` — e.g. editing this entry to Missed while another entry
// for the same dose already says Given. This is the "doesn't match the
// expected schedule" case LogEntryDetailSheet warns about before saving a
// status correction (a warning, not a block — see its handleSave). Slot
// matching is by scheduled_time's local time-of-day (or 'anytime' when
// unset), so only doses actually meant to be the same one are compared.
export function findScheduleConflict(
  entries: ActivityLogEntry[],
  entry: ActivityLogEntry,
  newStatus: MedicationLogStatus
): ActivityLogEntry | null {
  if (entry.kind !== 'medication' || !entry.medicationId) return null;
  const slot = doseSlotKey(entry);
  return (
    entries.find(
      (other) =>
        other.kind === 'medication' &&
        other.rawId !== entry.rawId &&
        other.medicationId === entry.medicationId &&
        other.medicationStatus &&
        other.medicationStatus !== newStatus &&
        doseSlotKey(other) === slot &&
        sameLocalDay(other.timestamp, entry.timestamp)
    ) ?? null
  );
}

const MEDICATION_STATUS_LABEL: Record<MedicationLogStatus, string> = {
  given: 'Given',
  missed: 'Missed',
  refused: 'Refused',
};

const INTAKE_AMOUNT_LABEL: Record<string, string> = {
  all: 'All',
  most: 'Most',
  some: 'Some',
  none: 'None',
};

type NamedRow = { name: string } | { name: string }[] | null;

function actorName(value: NamedRow): string {
  const row = Array.isArray(value) ? value[0] : value;
  return row?.name ?? 'Unknown';
}

// Merges the three tables everything gets logged into (medication_log,
// intake_log, issue_flag) into one reverse-chronological feed for the Logs
// screen. issue_flag.created_at requires migration
// 20260714020000_issue_flag_created_at.sql to be applied.
export function useActivityLog(patientId: string | null) {
  const [entries, setEntries] = useState<ActivityLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Refetches happen on every tab focus; only the first fetch should blank
  // the list behind a spinner.
  const hasLoaded = useRef(false);
  // Entries optimistically hidden but still inside their undo grace period —
  // the row is still in the DB until the grace timer fires, so a refetch
  // (e.g. from the focus-triggered refetch racing the grace period) must
  // not resurrect them just because the backing row hasn't been deleted yet.
  const pendingDeleteIds = useRef<Set<string>>(new Set());

  const refetch = useCallback(async () => {
    if (!patientId) {
      setLoading(false);
      return;
    }
    if (!hasLoaded.current) setLoading(true);
    setError(null);

    const [medicationLogs, intakeLogs, flags] = await Promise.all([
      supabase
        .from('medication_log')
        .select(
          'id, medication_id, status, administered_time, scheduled_time, notes, medication:medication_id(name, dosage), administered_by:administered_by(name)'
        )
        .eq('patient_id', patientId)
        .order('administered_time', { ascending: false }),
      supabase
        .from('intake_log')
        .select('id, type, timestamp, end_time, amount, item, detail, logged_by:logged_by(name)')
        .eq('patient_id', patientId)
        .order('timestamp', { ascending: false }),
      supabase
        .from('issue_flag')
        .select(
          'id, severity, description, status, created_at, source_status_check_id, raised_by:raised_by(name), resolved_by:resolved_by(name)'
        )
        .eq('patient_id', patientId)
        .order('created_at', { ascending: false }),
    ]);

    const firstError =
      medicationLogs.error?.message ?? intakeLogs.error?.message ?? flags.error?.message ?? null;
    if (firstError) setError(firstError);

    // A Concerning/Urgent check-in raises a flag alongside its status_check
    // row (see CheckInSheet's onConfirm in components/shift/shift-control.tsx),
    // linked via issue_flag.source_status_check_id. Rather than show both as
    // separate entries, fold the flag into its check-in's entry below and
    // drop it from flagEntries — mergedFlagIds tracks which ones were used
    // that way so they aren't rendered twice.
    const flagsBySourceCheckId = new Map<string, NonNullable<typeof flags.data>[number]>();
    (flags.data ?? []).forEach((row) => {
      if (row.source_status_check_id) flagsBySourceCheckId.set(row.source_status_check_id, row);
    });
    const mergedFlagIds = new Set<string>();

    const medicationEntries: ActivityLogEntry[] = (medicationLogs.data ?? []).map((row) => {
      const medication = Array.isArray(row.medication) ? row.medication[0] : row.medication;
      return {
        id: `medication-${row.id}`,
        rawId: row.id,
        kind: 'medication',
        timestamp: row.administered_time ?? new Date(0).toISOString(),
        title: `${medication?.name ?? 'Medication'} — ${MEDICATION_STATUS_LABEL[row.status as MedicationLogStatus]}`,
        subtitle: [medication?.dosage, row.notes].filter(Boolean).join(' · ') || null,
        actorName: actorName(row.administered_by),
        medicationStatus: row.status as MedicationLogStatus,
        medicationId: row.medication_id as string,
        scheduledTime: row.scheduled_time as string | null,
        notes: row.notes ?? null,
      };
    });

    const intakeEntries: ActivityLogEntry[] = (intakeLogs.data ?? []).map((row) => {
      if (row.type === 'last_known_well') {
        return {
          id: `intake-${row.id}`,
          rawId: row.id,
          kind: 'lkw',
          timestamp: row.timestamp,
          title: 'Last seen well marked',
          subtitle: null,
          actorName: actorName(row.logged_by),
          notes: row.detail ?? null,
        };
      }
      if (row.type === 'status_check') {
        const flag = flagsBySourceCheckId.get(row.id);
        if (flag) mergedFlagIds.add(flag.id);
        const baseTitle = row.amount ? `Checked in — ${row.amount}` : 'Checked in';
        return {
          id: `intake-${row.id}`,
          rawId: row.id,
          kind: 'statusCheck',
          timestamp: row.timestamp,
          title: flag ? `${baseTitle} · Flag raised` : baseTitle,
          subtitle: row.detail ?? null,
          actorName: actorName(row.logged_by),
          notes: row.detail ?? null,
          severity: flag?.severity,
          flagStatus: flag?.status,
        };
      }
      if (row.type === 'sleep') {
        return {
          id: `intake-${row.id}`,
          rawId: row.id,
          kind: 'sleep',
          timestamp: row.timestamp,
          title: row.end_time
            ? `Sleep — ${formatDuration(row.timestamp, new Date(row.end_time))}`
            : 'Sleep — in progress',
          subtitle: row.detail ?? null,
          actorName: actorName(row.logged_by),
          notes: row.detail ?? null,
        };
      }
      if (row.type === 'activity') {
        // The activity's name lives in `amount` (see the migration) — it
        // carries the entry, so it's the title, with the duration or an
        // in-progress marker after it exactly like sleep.
        const name = row.amount ?? 'Activity';
        return {
          id: `intake-${row.id}`,
          rawId: row.id,
          kind: 'activity',
          timestamp: row.timestamp,
          title: row.end_time
            ? `${name} — ${formatDuration(row.timestamp, new Date(row.end_time))}`
            : `${name} — in progress`,
          subtitle: row.detail ?? null,
          actorName: actorName(row.logged_by),
          notes: row.detail ?? null,
        };
      }
      const typeLabel = row.type === 'food' ? 'Food' : 'Fluid';
      const amountLabel = row.amount ? (INTAKE_AMOUNT_LABEL[row.amount] ?? row.amount) : null;
      // What it was, when it was named, leads — "Soup — most" says more at a
      // glance than "Food intake — most". The Food/Fluid label is what the
      // entry falls back to, so an entry logged without an item reads
      // exactly as it always did.
      const intakeLabel = (row.item as string | null)?.trim() || `${typeLabel} intake`;
      return {
        id: `intake-${row.id}`,
        rawId: row.id,
        kind: 'intake',
        timestamp: row.timestamp,
        title: amountLabel ? `${intakeLabel} — ${amountLabel}` : intakeLabel,
        subtitle: row.detail ?? null,
        actorName: actorName(row.logged_by),
        notes: row.detail ?? null,
      };
    });

    const flagEntries: ActivityLogEntry[] = (flags.data ?? [])
      .filter((row) => !mergedFlagIds.has(row.id))
      .map((row) => ({
        id: `flag-${row.id}`,
        rawId: row.id,
        kind: 'flag',
        timestamp: row.created_at,
        title: `Flag raised · ${row.status === 'resolved' ? 'Resolved' : 'Open'}`,
        subtitle: row.description,
        actorName: actorName(row.raised_by),
        severity: row.severity,
        flagStatus: row.status,
        notes: row.description ?? null,
      }));

    const merged = [...medicationEntries, ...intakeEntries, ...flagEntries]
      .filter((e) => !pendingDeleteIds.current.has(e.id))
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    setEntries(merged);
    hasLoaded.current = true;
    setLoading(false);
  }, [patientId]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  // Optimistically hides the entry and returns an `undo` callback. If undo
  // isn't called within the grace period, the row is actually deleted from
  // its backing table. This is a client-side grace period, not a soft
  // delete — there's no server-side undo once the timer fires.
  const deleteEntry = useCallback((entry: ActivityLogEntry) => {
    pendingDeleteIds.current.add(entry.id);
    setEntries((prev) => prev.filter((e) => e.id !== entry.id));

    let undone = false;
    const timer = setTimeout(async () => {
      if (undone) return;
      pendingDeleteIds.current.delete(entry.id);
      const { table } = TABLE_BY_KIND[entry.kind];
      await supabase.from(table).delete().eq('id', entry.rawId);
    }, UNDO_GRACE_PERIOD_MS);

    const undo = () => {
      if (undone) return;
      undone = true;
      pendingDeleteIds.current.delete(entry.id);
      clearTimeout(timer);
      setEntries((prev) => {
        if (prev.some((e) => e.id === entry.id)) return prev;
        return [...prev, entry].sort(
          (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
        );
      });
    };

    return { undo };
  }, []);

  // Commits whatever subset of (timestamp, status, notes) actually changed
  // in the entry detail sheet as a single update — the sheet has one Save
  // action regardless of which of its sections were touched, so this is the
  // one function it calls, rather than one call per section. For medication
  // entries all three live on the same medication_log row, so this is a
  // single round trip; other kinds simply don't set the fields they don't
  // support (`payload` ends up with only the keys that apply).
  const updateEntry = useCallback(
    async (
      entry: ActivityLogEntry,
      changes: { timestamp?: string; status?: MedicationLogStatus; notes?: string }
    ) => {
      const { table, timestampColumn } = TABLE_BY_KIND[entry.kind];
      const notesColumn = NOTES_COLUMN_BY_KIND[entry.kind];
      const payload: Record<string, string | null> = {};

      if (changes.timestamp !== undefined) {
        if (!timestampColumn) return { error: "This entry's time cannot be edited" };
        payload[timestampColumn] = changes.timestamp;
      }
      if (changes.status !== undefined) {
        if (entry.kind !== 'medication') return { error: "This entry's status cannot be edited" };
        payload.status = changes.status;
      }
      if (changes.notes !== undefined) {
        const trimmed = changes.notes.trim();
        payload[notesColumn] = entry.kind === 'flag' ? trimmed : trimmed || null;
      }
      if (Object.keys(payload).length === 0) return { error: null };

      const { error } = await supabase.from(table).update(payload).eq('id', entry.rawId);
      if (error) return { error: error.message };
      await refetch();
      return { error: null };
    },
    [refetch]
  );

  return {
    entries,
    loading,
    error,
    refetch,
    deleteEntry,
    updateEntry,
  };
}
