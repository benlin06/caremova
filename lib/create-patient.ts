import type { Patient } from '@/hooks/use-patient';
import { parseConditions, serializeConditions } from '@/lib/conditions';
import { supabase } from '@/lib/supabase';

// Everything the create_patient() RPC accepts, in the shape the form holds
// it (strings, not nulls — the trimming/nulling happens once, on submit).
// Shared by the two entry points into patient creation:
// components/shift/create-patient-screen.tsx (the zero-patients onboarding
// flow) and components/patient/create-patient-sheet.tsx (an existing user
// adding another patient). They render the same fields via
// components/patient/patient-create-fields.tsx.
export type PatientCreateValues = {
  name: string;
  dob: string | null;
  primaryConditions: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  primaryDoctorName: string;
  primaryDoctorPhone: string;
};

export const EMPTY_PATIENT_CREATE_VALUES: PatientCreateValues = {
  name: '',
  dob: null,
  primaryConditions: '',
  emergencyContactName: '',
  emergencyContactPhone: '',
  primaryDoctorName: '',
  primaryDoctorPhone: '',
};

// Name is the only required field; everything else is optional and lands as
// null when blank. Conditions typed as free text are serialized into the
// same JSON-array shape EditPatientSheet writes (see lib/conditions.ts), so
// a patient created here doesn't need re-saving before its conditions render
// as tags.
//
// There is no role argument. create_patient() always makes the caller the
// new patient's primary_caretaker — see
// 20260811000000_create_patient_always_primary.sql for why picking a
// different role here used to orphan the team. Handing the team to someone
// else is a transfer after the fact (PatientCreatedSheet offers it straight
// away), not a choice at creation time.
export async function createPatient(
  values: PatientCreateValues
): Promise<{ data: Patient | null; error: string | null }> {
  const name = values.name.trim();
  if (!name) return { data: null, error: 'Patient name is required.' };

  const { data, error } = await supabase.rpc('create_patient', {
    p_name: name,
    p_dob: values.dob || null,
    p_primary_conditions: serializeConditions(parseConditions(values.primaryConditions)),
    p_emergency_contact_name: values.emergencyContactName.trim() || null,
    p_emergency_contact_phone: values.emergencyContactPhone.trim() || null,
    p_primary_doctor_name: values.primaryDoctorName.trim() || null,
    p_primary_doctor_phone: values.primaryDoctorPhone.trim() || null,
  });

  if (error) return { data: null, error: error.message };
  return { data: data as Patient, error: null };
}
