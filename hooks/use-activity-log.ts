import { useCallback, useEffect, useRef, useState } from 'react';

import { formatDuration } from '@/lib/format-time';
import { supabase } from '@/lib/supabase';
import type { MedicationLogStatus } from '@/hooks/use-medications';
import type { Severity } from '@/hooks/use-shift-screen';

export type ActivityLogKind = 'medication' | 'intake' | 'lkw' | 'statusCheck' | 'sleep' | 'flag';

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
};

// Which table/column backs each entry kind, for delete + timestamp-edit
// mutations. issue_flag has no editable timestamp column exposed here.
const TABLE_BY_KIND: Record<ActivityLogKind, { table: string; timestampColumn: string | null }> = {
  medication: { table: 'medication_log', timestampColumn: 'administered_time' },
  intake: { table: 'intake_log', timestampColumn: 'timestamp' },
  lkw: { table: 'intake_log', timestampColumn: 'timestamp' },
  statusCheck: { table: 'intake_log', timestampColumn: 'timestamp' },
  sleep: { table: 'intake_log', timestampColumn: 'timestamp' },
  flag: { table: 'issue_flag', timestampColumn: null },
};

const UNDO_GRACE_PERIOD_MS = 5000;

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
          'id, status, administered_time, notes, medication:medication_id(name, dosage), administered_by:administered_by(name)'
        )
        .eq('patient_id', patientId)
        .order('administered_time', { ascending: false }),
      supabase
        .from('intake_log')
        .select('id, type, timestamp, end_time, amount, detail, logged_by:logged_by(name)')
        .eq('patient_id', patientId)
        .order('timestamp', { ascending: false }),
      supabase
        .from('issue_flag')
        .select(
          'id, severity, description, status, created_at, raised_by:raised_by(name), resolved_by:resolved_by(name)'
        )
        .eq('patient_id', patientId)
        .order('created_at', { ascending: false }),
    ]);

    const firstError =
      medicationLogs.error?.message ?? intakeLogs.error?.message ?? flags.error?.message ?? null;
    if (firstError) setError(firstError);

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
        };
      }
      if (row.type === 'status_check') {
        return {
          id: `intake-${row.id}`,
          rawId: row.id,
          kind: 'statusCheck',
          timestamp: row.timestamp,
          title: row.amount ? `Checked in — ${row.amount}` : 'Checked in',
          subtitle: row.detail ?? null,
          actorName: actorName(row.logged_by),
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
        };
      }
      const typeLabel = row.type === 'food' ? 'Food' : 'Fluid';
      const amountLabel = row.amount ? (INTAKE_AMOUNT_LABEL[row.amount] ?? row.amount) : null;
      return {
        id: `intake-${row.id}`,
        rawId: row.id,
        kind: 'intake',
        timestamp: row.timestamp,
        title: amountLabel ? `${typeLabel} intake — ${amountLabel}` : `${typeLabel} intake`,
        subtitle: row.detail ?? null,
        actorName: actorName(row.logged_by),
      };
    });

    const flagEntries: ActivityLogEntry[] = (flags.data ?? []).map((row) => ({
      id: `flag-${row.id}`,
      rawId: row.id,
      kind: 'flag',
      timestamp: row.created_at,
      title: `Flag raised · ${row.status === 'resolved' ? 'Resolved' : 'Open'}`,
      subtitle: row.description,
      actorName: actorName(row.raised_by),
      severity: row.severity,
      flagStatus: row.status,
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

  const updateEntryTimestamp = useCallback(async (entry: ActivityLogEntry, newIso: string) => {
    const { table, timestampColumn } = TABLE_BY_KIND[entry.kind];
    if (!timestampColumn) return { error: 'This entry\'s time cannot be edited' };
    const { error } = await supabase
      .from(table)
      .update({ [timestampColumn]: newIso })
      .eq('id', entry.rawId);
    if (error) return { error: error.message };
    setEntries((prev) =>
      prev
        .map((e) => (e.id === entry.id ? { ...e, timestamp: newIso } : e))
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    );
    return { error: null };
  }, []);

  // Corrects a logged medication's status (given/missed/refused) after the
  // fact — distinct from updateEntryTimestamp above, which only ever touched
  // the time. RLS (medication_log_update_carers) already limits this to
  // primary_caretaker/caretaker, same as the timestamp edit.
  const updateEntryStatus = useCallback(
    async (entry: ActivityLogEntry, status: MedicationLogStatus) => {
      if (entry.kind !== 'medication') return { error: "This entry's status cannot be edited" };
      const { error } = await supabase.from('medication_log').update({ status }).eq('id', entry.rawId);
      if (error) return { error: error.message };
      await refetch();
      return { error: null };
    },
    [refetch]
  );

  return { entries, loading, error, refetch, deleteEntry, updateEntryTimestamp, updateEntryStatus };
}
