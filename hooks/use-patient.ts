import AsyncStorage from '@react-native-async-storage/async-storage';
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

export type MyPatientMembership = {
  patientId: string;
  patient: Patient;
};

type MembershipRow = {
  patient_id: string;
  patient: Patient | Patient[] | null;
};

function activePatientStorageKey(userId: string) {
  return `carethread.activePatientId.${userId}`;
}

// Every active patient_membership row for the signed-in user, plus which one
// is "active" for this app session — persisted so it survives a reload —
// and the mutation to switch it. Almost everyone is on exactly one care
// team, so `patients` almost always has a single entry and there's nothing
// to switch between; components/profile/profile-screen.tsx only renders a
// switcher when patients.length > 1, so the common case never sees this.
export function useMyPatients(userId: string | null) {
  const [patients, setPatients] = useState<MyPatientMembership[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const fetchPatients = useCallback(async () => {
    if (!userId) {
      setPatients([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const [{ data, error }, storedId] = await Promise.all([
      supabase
        .from('patient_membership')
        // `!inner` on the embedded patient is required for `.eq('patient.status', ...)`
        // below to actually exclude non-matching rows — without it PostgREST
        // just returns `patient: null` for a filtered-out embed instead of
        // dropping the row. Archived patients (patient.status = 'archived',
        // set by deletePatient below) stay out of this list — they should
        // disappear from the Patient list/switcher for everyone, even though
        // the underlying rows and RLS access are untouched by archiving.
        .select('patient_id, patient:patient_id!inner(id, name, dob, photo_url, primary_conditions, sex)')
        .eq('user_id', userId)
        .eq('status', 'active')
        .eq('patient.status', 'active')
        .order('created_at', { ascending: true }),
      AsyncStorage.getItem(activePatientStorageKey(userId)),
    ]);
    if (!mountedRef.current) return;
    if (error) {
      // A transient failure here (network blip, etc) must not wipe out an
      // already-known patient list — patients.length === 0 is what sends
      // the user to CreatePatientScreen, and losing a known-good patient
      // to a blip invites them to hit "Create" again and mint a duplicate.
      setLoading(false);
      return;
    }
    const rows = (data as MembershipRow[] | null) ?? [];
    const list = rows
      .map((row) => {
        const patient = Array.isArray(row.patient) ? row.patient[0] : row.patient;
        return patient ? { patientId: row.patient_id, patient } : null;
      })
      .filter((entry): entry is MyPatientMembership => entry !== null);
    setPatients(list);
    // A previously-selected patient this hook already has in state (e.g. a
    // switch made earlier this session) takes priority over the persisted
    // value; either way, fall back to the first patient if the preferred id
    // no longer has an active membership (revoked, etc).
    setSelectedId((prev) => {
      const preferred = prev ?? storedId;
      if (preferred && list.some((entry) => entry.patientId === preferred)) return preferred;
      return list[0]?.patientId ?? null;
    });
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    fetchPatients();
  }, [fetchPatients]);

  const switchPatient = useCallback(
    (patientId: string) => {
      setSelectedId(patientId);
      if (userId) AsyncStorage.setItem(activePatientStorageKey(userId), patientId);
    },
    [userId]
  );

  const active = patients.find((entry) => entry.patientId === selectedId) ?? patients[0] ?? null;

  const updatePatient = useCallback(
    async (fields: PatientEditableFields) => {
      if (!active) return { error: 'Not ready yet' };
      const { data, error } = await supabase
        .from('patient')
        .update(fields)
        .eq('id', active.patientId)
        .select('id, name, dob, photo_url, primary_conditions, sex')
        .single();
      if (error) return { error: error.message };
      if (!mountedRef.current) return { error: null };
      setPatients((prev) =>
        prev.map((entry) => (entry.patientId === active.patientId ? { ...entry, patient: data } : entry))
      );
      return { error: null };
    },
    [active]
  );

  // "Delete Patient" is a soft delete: it sets patient.status to 'archived'
  // rather than removing the row (20260723010000_patient_archive_status.sql
  // also drops the old hard-delete RLS policy, so a real delete isn't even
  // reachable through the API anymore). Archiving is restricted to
  // primary_caretaker by the existing patient_update_primary policy — no new
  // policy or RPC needed. Archived patients drop out of fetchPatients above
  // for everyone, but patient_membership is untouched, so read access for
  // the rest of the care team (medications, logs, messages, etc.) is
  // unaffected — that's the whole point.
  const deletePatient = useCallback(async () => {
    if (!active) return { error: 'Not ready yet' };
    const { error } = await supabase.from('patient').update({ status: 'archived' }).eq('id', active.patientId);
    if (error) return { error: error.message };
    return { error: null };
  }, [active]);

  return {
    patients,
    patient: active?.patient ?? null,
    loading,
    refetch: fetchPatients,
    switchPatient,
    updatePatient,
    deletePatient,
  };
}
