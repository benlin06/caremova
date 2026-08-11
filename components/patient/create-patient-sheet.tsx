import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { PatientCreateFields } from '@/components/patient/patient-create-fields';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import type { Patient } from '@/hooks/use-patient';
import { useThemeColor } from '@/hooks/use-theme-color';
import {
  createPatient,
  EMPTY_PATIENT_CREATE_VALUES,
  type PatientCreateValues,
} from '@/lib/create-patient';

type CreatePatientSheetProps = {
  visible: boolean;
  onClose: () => void;
  onCreated: (patient: Patient) => void | Promise<void>;
};

// Same fields/RPC as components/shift/create-patient-screen.tsx (the
// zero-patients onboarding flow), rendered from the same
// PatientCreateFields — create_patient() has no "only if the caller has no
// patients yet" gate, so it's safe to call again here for an existing user
// adding an additional patient. The caller's role on the new team is theirs
// to pick in the form, defaulting to primary_caretaker.
export function CreatePatientSheet({ visible, onClose, onCreated }: CreatePatientSheetProps) {
  const [values, setValues] = useState<PatientCreateValues>(EMPTY_PATIENT_CREATE_VALUES);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const accent = useThemeColor({}, 'accent');
  const danger = useThemeColor({}, 'danger');

  useEffect(() => {
    if (visible) {
      setValues(EMPTY_PATIENT_CREATE_VALUES);
      setErrorMessage(null);
      setSubmitting(false);
    }
  }, [visible]);

  const handleCreate = async () => {
    setSubmitting(true);
    setErrorMessage(null);
    const { data, error } = await createPatient(values);
    setSubmitting(false);
    if (error || !data) {
      setErrorMessage(error ?? 'Could not create the patient.');
      return;
    }
    await onCreated(data);
  };

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={styles.content}>
        <Text style={[styles.title, { color: text }]}>Add a Patient</Text>
        <Text style={[styles.subtitle, { color: muted }]}>
          Only the name is required — everything else can be filled in later.
        </Text>

        <PatientCreateFields
          values={values}
          onChange={(patch) => setValues((prev) => ({ ...prev, ...patch }))}
          disabled={submitting}
        />

        {errorMessage && <Text style={[styles.error, { color: danger }]}>{errorMessage}</Text>}

        <Pressable
          onPress={handleCreate}
          disabled={submitting}
          style={({ pressed }) => [
            styles.confirmButton,
            { backgroundColor: accent },
            (pressed || submitting) && styles.dim,
          ]}>
          {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.confirmText}>Create</Text>}
        </Pressable>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: 8,
    gap: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 19,
    marginTop: -4,
  },
  error: {
    fontSize: 14,
  },
  confirmButton: {
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 4,
  },
  dim: {
    opacity: 0.6,
  },
  confirmText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
});
