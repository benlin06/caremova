import { useCallback, useEffect, useState } from 'react';

import {
  buildSchedule,
  effectiveSchedule,
  type MedicationFrequency,
  type MedicationSchedule,
} from '@/lib/medication-schedule';
import { supabase } from '@/lib/supabase';

export type MedicationLogStatus = 'given' | 'missed' | 'refused';

export type Medication = {
  id: string;
  name: string;
  dosage: string | null;
  // The original free-text schedule description, for medications carried
  // over from before dose times existed — shown as a hint when
  // needsTimeReview is set, otherwise unused. Never written by this app;
  // see lib/medication-schedule.ts's module doc.
  legacyScheduleNote: string | null;
  frequency: MedicationFrequency;
  days: number[];
  times: string[];
  // True when `times` is a fallback guess rather than something a person
  // actually entered — see effectiveSchedule().
  needsTimeReview: boolean;
};

export type MedicationFields = {
  name: string;
  dosage: string | null;
  frequency: MedicationFrequency;
  days: number[];
  times: string[];
};

type MedicationRow = {
  id: string;
  name: string;
  dosage: string | null;
  schedule: MedicationSchedule | null;
};

function toMedication(row: MedicationRow): Medication {
  const { times, needsTimeReview } = effectiveSchedule(row.schedule);
  return {
    id: row.id,
    name: row.name,
    dosage: row.dosage,
    legacyScheduleNote: row.schedule?.text ?? null,
    frequency: row.schedule?.frequency ?? 'daily',
    days: row.schedule?.days ?? [],
    times,
    needsTimeReview,
  };
}

// Active medication definitions for a patient, plus the mutations that
// touch them: adding/editing a medication (medication table) and logging an
// administration event against one (medication_log table) — distinct
// tables, see supabase/migrations/20260714000000_initial_schema.sql.
export function useMedications(patientId: string | null) {
  const [medications, setMedications] = useState<Medication[]>([]);
  const [loading, setLoading] = useState(true);

  const refetch = useCallback(async () => {
    if (!patientId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data } = await supabase
      .from('medication')
      .select('id, name, dosage, schedule')
      .eq('patient_id', patientId)
      .eq('active', true)
      .order('name');
    setMedications((data as MedicationRow[] | null)?.map(toMedication) ?? []);
    setLoading(false);
  }, [patientId]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const addMedication = useCallback(
    async (fields: MedicationFields) => {
      if (!patientId) return { error: 'Not ready yet' };
      const { error } = await supabase.from('medication').insert({
        patient_id: patientId,
        name: fields.name,
        dosage: fields.dosage,
        schedule: buildSchedule(fields),
      });
      if (error) return { error: error.message };
      await refetch();
      return { error: null };
    },
    [patientId, refetch]
  );

  const updateMedication = useCallback(
    async (id: string, fields: MedicationFields) => {
      const { error } = await supabase
        .from('medication')
        .update({
          name: fields.name,
          dosage: fields.dosage,
          schedule: buildSchedule(fields),
        })
        .eq('id', id);
      if (error) return { error: error.message };
      await refetch();
      return { error: null };
    },
    [refetch]
  );

  // Soft delete via the `active` flag rather than a hard delete — the row
  // (and its medication_id foreign key) must survive so medication_log
  // history stays intact; refetch() here already filters on active = true,
  // which is what drops it from this list and (via useTodaysMedications,
  // which applies the same filter) from Today's Medications / the Log
  // Medication sheet's active list.
  const deleteMedication = useCallback(
    async (id: string) => {
      const { error } = await supabase.from('medication').update({ active: false }).eq('id', id);
      if (error) return { error: error.message };
      await refetch();
      return { error: null };
    },
    [refetch]
  );

  return { medications, loading, refetch, addMedication, updateMedication, deleteMedication };
}
