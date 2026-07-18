import { useCallback, useEffect, useRef, useState } from 'react';

import { supabase } from '@/lib/supabase';
import type { MedicationLogStatus } from '@/hooks/use-medications';
import { describeFrequency, isDueOn, type MedicationSchedule } from '@/lib/medication-schedule';

export type MedicationTodayStatus = MedicationLogStatus | 'pending';

export type MedicationToday = {
  id: string;
  name: string;
  dosage: string | null;
  status: MedicationTodayStatus;
  loggedAt: string | null;
  dueToday: boolean;
  frequencyLabel: string | null;
};

function startOfTodayIso() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

// Today's status per active medication, derived from the most recent
// medication_log row administered since local midnight. Whether a
// medication is due today comes from its schedule jsonb (see
// lib/medication-schedule.ts); schedules without a structured frequency
// are treated as daily. Meds not due today are still returned (so the Log
// Medication sheet can offer off-schedule logging) but carry
// dueToday: false so the Today's Medications card can hide them.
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
        .select('id, medication_id, status, administered_time')
        .eq('patient_id', patientId)
        .gte('administered_time', startOfTodayIso())
        .order('administered_time', { ascending: false }),
    ]);

    const latestByMedication = new Map<string, { status: MedicationLogStatus; administered_time: string | null }>();
    for (const row of logsRes.data ?? []) {
      if (!latestByMedication.has(row.medication_id)) {
        latestByMedication.set(row.medication_id, {
          status: row.status as MedicationLogStatus,
          administered_time: row.administered_time,
        });
      }
    }

    const today = new Date();
    const merged: MedicationToday[] = (medsRes.data ?? []).map((med) => {
      const latest = latestByMedication.get(med.id);
      const schedule = (med.schedule ?? null) as MedicationSchedule | null;
      return {
        id: med.id,
        name: med.name,
        dosage: med.dosage,
        status: latest?.status ?? 'pending',
        loggedAt: latest?.administered_time ?? null,
        dueToday: isDueOn(schedule, today),
        frequencyLabel: describeFrequency(schedule),
      };
    });

    setItems(merged);
    hasLoaded.current = true;
    setLoading(false);
  }, [patientId]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const logMedication = useCallback(
    async (medicationId: string, status: MedicationLogStatus, administeredBy: string, notes?: string) => {
      if (!patientId) return { error: 'Not ready yet' };
      const { error } = await supabase.from('medication_log').insert({
        medication_id: medicationId,
        patient_id: patientId,
        administered_by: administeredBy,
        status,
        administered_time: new Date().toISOString(),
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
