import { createContext, useContext, type PropsWithChildren } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { CreatePatientScreen } from '@/components/shift/create-patient-screen';
import { InviteAcceptGate } from '@/components/patient/invite-accept-gate';
import { useAppUser, type AppUser } from '@/hooks/use-app-user';
import { useMyInvites } from '@/hooks/use-my-invites';
import { usePatient, type Patient, type PatientEditableFields } from '@/hooks/use-patient';
import { useThemeColor } from '@/hooks/use-theme-color';

type PatientContextValue = {
  user: AppUser;
  patient: Patient;
  updatePatient: (fields: PatientEditableFields) => Promise<{ error: string | null }>;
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
  const { user, loading: userLoading } = useAppUser();
  const {
    patient,
    loading: patientLoading,
    refetch: refetchPatient,
    updatePatient,
  } = usePatient(user?.id ?? null);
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
    return <CreatePatientScreen onCreated={refetchPatient} />;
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
    return <CreatePatientScreen onCreated={refetchPatient} />;
  }

  return (
    <PatientContext.Provider value={{ user, patient, updatePatient }}>{children}</PatientContext.Provider>
  );
}
