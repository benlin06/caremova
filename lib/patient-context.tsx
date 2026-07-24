import { createContext, useContext, type PropsWithChildren } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { CreatePatientScreen } from '@/components/shift/create-patient-screen';
import { InviteAcceptGate } from '@/components/patient/invite-accept-gate';
import { useAppUser, type AppUser, type ProfileEditableFields } from '@/hooks/use-app-user';
import { useMyInvites } from '@/hooks/use-my-invites';
import { useMyPatients, type MyPatientMembership, type Patient, type PatientEditableFields } from '@/hooks/use-patient';
import { useThemeColor } from '@/hooks/use-theme-color';

type PatientContextValue = {
  user: AppUser;
  updateProfile: (fields: ProfileEditableFields) => Promise<{ error: string | null }>;
  updateEmail: (email: string) => Promise<{ error: string | null }>;
  sendPasswordReset: () => Promise<{ error: string | null }>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<{ error: string | null }>;
  patient: Patient;
  updatePatient: (fields: PatientEditableFields) => Promise<{ error: string | null }>;
  // Archives the active patient (soft delete — see deletePatient in
  // hooks/use-patient.ts). Restricted server-side (RLS) to primary_caretaker.
  deletePatient: () => Promise<{ error: string | null }>;
  // Every active patient this user belongs to, and the mutation to change
  // which one `patient` above resolves to. Almost always length 1 — see
  // components/profile/profile-screen.tsx, which only shows a switcher UI
  // when there's actually a choice to make.
  patients: MyPatientMembership[];
  // Patients this user was (and still is, per patient_membership) an active
  // team member of, that have since been archived by their
  // primary_caretaker. Read-only — surfaced via Profile's Archived Patients
  // section, not part of the active-patient switcher.
  archivedPatients: MyPatientMembership[];
  switchPatient: (patientId: string) => void;
  // Re-reads the caller's patient_membership rows — needed after leaving a
  // care team, since that patient should immediately drop out of `patients`
  // and, if it was the active one, `patient` needs to resolve to whatever's
  // left (or fall back to CreatePatientScreen if nothing is).
  refetchPatients: () => Promise<void>;
};

const PatientContext = createContext<PatientContextValue | null>(null);

// Every tab screen needs the same current user + active patient. Gating on
// "no patient yet" happens once here (instead of once per screen), so a
// screen only ever renders once both are guaranteed non-null.
export function usePatientContext() {
  const ctx = useContext(PatientContext);
  if (!ctx) throw new Error('usePatientContext must be used within a PatientProvider');
  return ctx;
}

export function PatientProvider({ children }: PropsWithChildren) {
  const background = useThemeColor({}, 'background');
  const {
    user,
    loading: userLoading,
    updateProfile,
    updateEmail,
    sendPasswordReset,
    changePassword,
  } = useAppUser();
  const {
    patient,
    patients,
    archivedPatients,
    loading: patientLoading,
    refetch: refetchPatient,
    updatePatient,
    switchPatient,
    deletePatient,
  } = useMyPatients(user?.id ?? null);
  // Fetched unconditionally (not gated on "no patient yet") so its loading
  // state settles in step with patientLoading instead of one render behind
  // it — gating this on `!patient` created a frame where patient had just
  // resolved to null but the invites hook's argument had only just flipped
  // from null to the real user id, so its (still-stale) `invites: []` was
  // read before the real fetch even started, flashing CreatePatientScreen
  // for a user who actually had a pending invite. The extra query this
  // costs for users who already have an active patient is cheap and only
  // ever runs once per app load.
  const {
    invites,
    loading: invitesLoading,
    accept,
    decline,
  } = useMyInvites(user?.id ?? null);

  if (userLoading || patientLoading || (!patient && invitesLoading)) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: background }}>
        <ActivityIndicator />
      </View>
    );
  }

  if (!user) {
    return <CreatePatientScreen onCreated={refetchPatient} archivedPatients={archivedPatients} />;
  }

  if (!patient) {
    if (invites.length > 0) {
      return (
        <InviteAcceptGate
          invites={invites}
          onAccept={async (id) => {
            const result = await accept(id);
            if (!result.error) await refetchPatient();
            return result;
          }}
          onDecline={decline}
        />
      );
    }
    // A user with no active patient but at least one archived one (e.g. a
    // family member whose only patient the primary_caretaker just archived)
    // still needs a way to reach that archived data, not just "Create a
    // patient" — CreatePatientScreen shows both.
    return <CreatePatientScreen onCreated={refetchPatient} archivedPatients={archivedPatients} />;
  }

  return (
    <PatientContext.Provider
      value={{
        user,
        updateProfile,
        updateEmail,
        sendPasswordReset,
        changePassword,
        patient,
        updatePatient,
        deletePatient,
        patients,
        archivedPatients,
        switchPatient,
        refetchPatients: refetchPatient,
      }}>
      {children}
    </PatientContext.Provider>
  );
}
