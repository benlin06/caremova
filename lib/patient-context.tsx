import { createContext, useContext, type PropsWithChildren } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { CreatePatientScreen } from '@/components/shift/create-patient-screen';
import { useAppUser, type AppUser } from '@/hooks/use-app-user';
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

  if (userLoading || patientLoading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: background }}>
        <ActivityIndicator />
      </View>
    );
  }

  if (!user || !patient) {
    return <CreatePatientScreen onCreated={refetchPatient} />;
  }

  return (
    <PatientContext.Provider value={{ user, patient, updatePatient }}>{children}</PatientContext.Provider>
  );
}
