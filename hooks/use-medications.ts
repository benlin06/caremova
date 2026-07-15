import { useCallback, useEffect, useState } from 'react';

import { supabase } from '@/lib/supabase';

export type MedicationLogStatus = 'given' | 'missed' | 'refused';

export type Medication = {
  id: string;
  name: string;
  dosage: string | null;
};

// Active medication definitions for a patient, plus the two mutations that
// touch them: adding a new medication (medication table) and logging an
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
      .select('id, name, dosage')
      .eq('patient_id', patientId)
      .eq('active', true)
      .order('name');
    setMedications(data ?? []);
    setLoading(false);
  }, [patientId]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const addMedication = useCallback(
    async (fields: { name: string; dosage: string | null; scheduleText: string | null }) => {
      if (!patientId) return { error: 'Not ready yet' };
      const { error } = await supabase.from('medication').insert({
        patient_id: patientId,
        name: fields.name,
        dosage: fields.dosage,
        schedule: fields.scheduleText ? { text: fields.scheduleText } : null,
      });
      if (error) return { error: error.message };
      await refetch();
      return { error: null };
    },
    [patientId, refetch]
  );

  const logMedication = useCallback(
    async (medicationId: string, status: MedicationLogStatus, administeredBy: string) => {
      if (!patientId) return { error: 'Not ready yet' };
      const { error } = await supabase.from('medication_log').insert({
        medication_id: medicationId,
        patient_id: patientId,
        administered_by: administeredBy,
        status,
        administered_time: new Date().toISOString(),
      });
      return { error: error?.message ?? null };
    },
    [patientId]
  );

  return { medications, loading, refetch, addMedication, logMedication };
}
