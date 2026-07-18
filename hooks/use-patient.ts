import { useCallback, useEffect, useRef, useState } from 'react';

import { supabase } from '@/lib/supabase';

export type Patient = {
  id: string;
  name: string;
  dob: string | null;
  photo_url: string | null;
  primary_conditions: string | null;
  sex: string | null;
};

export type PatientEditableFields = {
  name: string;
  dob: string | null;
  primary_conditions: string | null;
  sex: string | null;
};

type MembershipRow = {
  patient: Patient | Patient[] | null;
};

// A caretaker's active patient. If they're on more than one care team this
// takes the first active membership — a patient switcher is out of scope for
// this pass.
export function usePatient(userId: string | null) {
  const [patient, setPatient] = useState<Patient | null>(null);
  const [loading, setLoading] = useState(true);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const fetchPatient = useCallback(async () => {
    if (!userId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error } = await supabase
      .from('patient_membership')
      .select('patient:patient_id(id, name, dob, photo_url, primary_conditions, sex)')
      .eq('user_id', userId)
      .eq('status', 'active')
      .limit(1);
    if (!mountedRef.current) return;
    const row = (data as MembershipRow[] | null)?.[0];
    const patientRow = Array.isArray(row?.patient) ? row?.patient[0] : row?.patient;
    if (!error && patientRow) setPatient(patientRow);
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    fetchPatient();
  }, [fetchPatient]);

  const updatePatient = useCallback(
    async (fields: PatientEditableFields) => {
      if (!patient) return { error: 'Not ready yet' };
      const { data, error } = await supabase
        .from('patient')
        .update(fields)
        .eq('id', patient.id)
        .select('id, name, dob, photo_url, primary_conditions, sex')
        .single();
      if (error) return { error: error.message };
      if (!mountedRef.current) return { error: null };
      setPatient(data);
      return { error: null };
    },
    [patient]
  );

  return { patient, loading, refetch: fetchPatient, updatePatient };
}
