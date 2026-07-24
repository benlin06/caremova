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
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  primary_doctor_name: string | null;
  primary_doctor_phone: string | null;
  // Who archived this patient (see deletePatient below and
  // 20260724020000_patient_unarchive.sql) — only set while status is
  // 'archived'. Drives the Unarchive button on archived-patient-screen.tsx,
  // which is restricted to whoever this is, not just the current
  // primary_caretaker (that role can move on via transferPrimaryCaretaker
  // after the archive happened).
  archived_by: string | null;
};

export type PatientEditableFields = {
  name: string;
  dob: string | null;
  primary_conditions: string | null;
  sex: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  primary_doctor_name: string | null;
  primary_doctor_phone: string | null;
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

const PATIENT_COLUMNS =
  'id, name, dob, photo_url, primary_conditions, sex, emergency_contact_name, emergency_contact_phone, primary_doctor_name, primary_doctor_phone, archived_by';

// Every active patient_membership row for the signed-in user, plus which one
// is "active" for this app session — persisted so it survives a reload —
// and the mutation to switch it. Almost everyone is on exactly one care
// team, so `patients` almost always has a single entry and there's nothing
// to switch between; components/profile/profile-screen.tsx only renders a
// switcher when patients.length > 1, so the common case never sees this.
function mapMembershipRows(rows: MembershipRow[] | null): MyPatientMembership[] {
  return (rows ?? [])
    .map((row) => {
      const patient = Array.isArray(row.patient) ? row.patient[0] : row.patient;
      return patient ? { patientId: row.patient_id, patient } : null;
    })
    .filter((entry): entry is MyPatientMembership => entry !== null);
}

export function useMyPatients(userId: string | null) {
  const [patients, setPatients] = useState<MyPatientMembership[]>([]);
  const [archivedPatients, setArchivedPatients] = useState<MyPatientMembership[]>([]);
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
      setArchivedPatients([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const [{ data, error }, archivedResult, storedId] = await Promise.all([
      supabase
        .from('patient_membership')
        // `!inner` on the embedded patient is required for `.eq('patient.status', ...)`
        // below to actually exclude non-matching rows — without it PostgREST
        // just returns `patient: null` for a filtered-out embed instead of
        // dropping the row. Archived patients (patient.status = 'archived',
        // set by deletePatient below) stay out of *this* list — that's what
        // keeps them out of the primary_caretaker's active-patient
        // switcher/creation flow — but they're still fully readable via the
        // archivedPatients query below, since archiving never touches
        // patient_membership.
        .select(`patient_id, patient:patient_id!inner(${PATIENT_COLUMNS})`)
        .eq('user_id', userId)
        .eq('status', 'active')
        .eq('patient.status', 'active')
        .order('created_at', { ascending: true }),
      // Every patient this user was (and still is, per patient_membership)
      // an active team member of, that has since been archived — surfaced
      // read-only via the "Archived Patients" section on Profile /
      // CreatePatientScreen so archiving isn't just theoretically
      // non-destructive, it's actually reachable.
      supabase
        .from('patient_membership')
        .select(`patient_id, patient:patient_id!inner(${PATIENT_COLUMNS})`)
        .eq('user_id', userId)
        .eq('status', 'active')
        .eq('patient.status', 'archived')
        .order('created_at', { ascending: false }),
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
    const list = mapMembershipRows(data as MembershipRow[] | null);
    setPatients(list);
    if (!archivedResult.error) {
      setArchivedPatients(mapMembershipRows(archivedResult.data as MembershipRow[] | null));
    }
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
        .select(PATIENT_COLUMNS)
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
  // policy or RPC needed. Archived patients drop out of the active
  // `patients` list above for everyone (and out of anyone's active-patient
  // switcher/creation flow), but patient_membership is untouched, so read
  // access for the rest of the care team (medications, logs, messages,
  // etc.) is unaffected, and the patient reappears in `archivedPatients`
  // for anyone who was on the team — that's the whole point.
  const deletePatient = useCallback(async () => {
    if (!active || !userId) return { error: 'Not ready yet' };
    // archived_by records who did this, independent of who's
    // primary_caretaker later — see the Patient.archived_by comment above
    // and 20260724020000_patient_unarchive.sql's unarchive_patient(), which
    // is restricted to this exact value.
    const { error } = await supabase
      .from('patient')
      .update({ status: 'archived', archived_by: userId })
      .eq('id', active.patientId);
    if (error) return { error: error.message };
    return { error: null };
  }, [active, userId]);

  return {
    patients,
    archivedPatients,
    patient: active?.patient ?? null,
    loading,
    refetch: fetchPatients,
    switchPatient,
    updatePatient,
    deletePatient,
  };
}

// Read-only lookup for a single patient by id, independent of active-patient
// state — backs the archived-patient detail screen (reached from the
// Archived Patients section on Profile / CreatePatientScreen), which must
// stay readable for anyone still an active patient_membership row even
// though the patient itself is no longer anyone's "active" patient.
// patient_select_members already allows this for any active member
// regardless of patient.status, so no RLS changes are needed.
export function usePatientById(patientId: string | null) {
  const [patient, setPatient] = useState<Patient | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!patientId) {
      setPatient(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    supabase
      .from('patient')
      .select(PATIENT_COLUMNS)
      .eq('id', patientId)
      .single()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          setError(error.message);
        } else {
          setPatient(data);
        }
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [patientId]);

  return { patient, loading, error };
}
