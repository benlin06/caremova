import { useCallback, useEffect, useRef, useState } from 'react';

import { supabase } from '@/lib/supabase';
import type { MedicationLogStatus } from '@/hooks/use-medications';
import {
  describeFrequency,
  doseSlots,
  effectiveSchedule,
  isDueOn,
  timeOfDay,
  withTimeToday,
  type DoseSlot,
  type MedicationSchedule,
} from '@/lib/medication-schedule';

export type MedicationTodayStatus = MedicationLogStatus | 'pending';

// One dose slot for one medication, today — the unit both Today's
// Medications and the Log Medication sheet work in. A medication scheduled
// for 8:00 AM and 8:00 PM produces two of these; a medication with no fixed
// time produces one, with `time: null` ("anytime").
export type MedicationToday = {
  // Stable per dose slot: `${medicationId}::${time ?? 'anytime'}`.
  id: string;
  medicationId: string;
  name: string;
  dosage: string | null;
  time: DoseSlot;
  status: MedicationTodayStatus;
  loggedAt: string | null;
  dueToday: boolean;
  frequencyLabel: string | null;
  // True when this medication has more than one dose slot today — lets the
  // UI show the time next to the name even for a medication whose times
  // haven't been reviewed yet.
  multipleDosesToday: boolean;
  needsTimeReview: boolean;
};

function startOfTodayIso() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

type TodayLogRow = {
  id: string;
  medication_id: string;
  status: MedicationLogStatus;
  administered_time: string | null;
  scheduled_time: string | null;
};

// Assigns today's medication_log rows to a medication's dose slots.
// Logs stamped with a scheduled_time (every log the app writes going
// forward — see logMedication below) match the slot whose time-of-day
// equals theirs. Logs without one — the only ones left once this feature
// has been live a full day — are assigned to whichever slot doesn't have a
// match yet, oldest log first, so a medication logged before this shipped
// still reads as logged rather than as freshly pending.
function assignLogsToSlots(
  slots: DoseSlot[],
  logs: TodayLogRow[]
): Map<string, TodayLogRow> {
  const bySlotKey = new Map<string, TodayLogRow>();
  const unassigned: TodayLogRow[] = [];
  const sorted = [...logs].sort((a, b) =>
    (a.administered_time ?? '').localeCompare(b.administered_time ?? '')
  );

  for (const log of sorted) {
    if (log.scheduled_time) {
      const key = timeOfDay(log.scheduled_time);
      if (slots.includes(key) && !bySlotKey.has(key)) {
        bySlotKey.set(key, log);
        continue;
      }
    }
    unassigned.push(log);
  }

  for (const slot of slots) {
    const key = slot ?? 'anytime';
    if (bySlotKey.has(key)) continue;
    const next = unassigned.shift();
    if (next) bySlotKey.set(key, next);
  }

  return bySlotKey;
}

// Today's status per active medication, split by dose slot (see
// doseSlots() in lib/medication-schedule.ts) and derived from the
// medication_log rows administered since local midnight. A medication due
// twice today shows two independent Pending/Given/Missed/Refused rows, so
// logging the morning dose doesn't flip the evening one to Given. Meds not
// due today are still returned (so the Log Medication sheet can offer
// off-schedule logging) but carry dueToday: false so the Today's
// Medications card can hide them.
export function useTodaysMedications(patientId: string | null) {
  const [items, setItems] = useState<MedicationToday[]>([]);
  const [loading, setLoading] = useState(true);
  // Refetches happen on every tab focus and after each log; only the first
  // fetch should blank the UI behind a spinner.
  const hasLoaded = useRef(false);

  const refetch = useCallback(async () => {
    if (!patientId) {
      setLoading(false);
      return;
    }
    if (!hasLoaded.current) setLoading(true);
    const [medsRes, logsRes] = await Promise.all([
      supabase
        .from('medication')
        .select('id, name, dosage, schedule')
        .eq('patient_id', patientId)
        .eq('active', true)
        .order('name'),
      supabase
        .from('medication_log')
        .select('id, medication_id, status, administered_time, scheduled_time')
        .eq('patient_id', patientId)
        .gte('administered_time', startOfTodayIso()),
    ]);

    const logsByMedication = new Map<string, TodayLogRow[]>();
    for (const row of (logsRes.data ?? []) as TodayLogRow[]) {
      const list = logsByMedication.get(row.medication_id) ?? [];
      list.push(row);
      logsByMedication.set(row.medication_id, list);
    }

    const today = new Date();
    const merged: MedicationToday[] = [];
    for (const med of medsRes.data ?? []) {
      const schedule = (med.schedule ?? null) as MedicationSchedule | null;
      const slots = doseSlots(schedule);
      const due = isDueOn(schedule, today);
      const { needsTimeReview } = effectiveSchedule(schedule);
      const logsForMed = logsByMedication.get(med.id) ?? [];
      const bySlot = assignLogsToSlots(slots, logsForMed);

      for (const slot of slots) {
        const log = bySlot.get(slot ?? 'anytime');
        merged.push({
          id: `${med.id}::${slot ?? 'anytime'}`,
          medicationId: med.id,
          name: med.name,
          dosage: med.dosage,
          time: slot,
          status: log?.status ?? 'pending',
          loggedAt: log?.administered_time ?? null,
          dueToday: due,
          frequencyLabel: describeFrequency(schedule),
          multipleDosesToday: slots.length > 1,
          needsTimeReview,
        });
      }
    }

    setItems(merged);
    hasLoaded.current = true;
    setLoading(false);
  }, [patientId]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const logMedication = useCallback(
    async (
      medicationId: string,
      slot: DoseSlot,
      status: MedicationLogStatus,
      administeredBy: string,
      notes?: string
    ) => {
      if (!patientId) return { error: 'Not ready yet' };
      const { error } = await supabase.from('medication_log').insert({
        medication_id: medicationId,
        patient_id: patientId,
        administered_by: administeredBy,
        status,
        administered_time: new Date().toISOString(),
        scheduled_time: slot ? withTimeToday(slot) : null,
        notes: notes?.trim() || null,
      });
      if (error) return { error: error.message };
      await refetch();
      return { error: null };
    },
    [patientId, refetch]
  );

  return { items, loading, refetch, logMedication };
}
