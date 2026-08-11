import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { PatientCreateFields } from '@/components/patient/patient-create-fields';
import { PatientCreatedBody } from '@/components/patient/patient-created-sheet';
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
  // `invite` is the answer to the handoff prompt this sheet shows once the
  // patient exists — true means "take me to the Care Team so I can invite
  // whoever should run this". The caller owns that navigation because
  // onCreated() also refetches the patient list, which remounts the tab tree.
  onCreated: (patient: Patient, options: { invite: boolean }) => void | Promise<void>;
};

// Same fields/RPC as components/shift/create-patient-screen.tsx (the
// zero-patients onboarding flow), rendered from the same
// PatientCreateFields — create_patient() has no "only if the caller has no
// patients yet" gate, so it's safe to call again here for an existing user
// adding an additional patient. The caller always becomes the new patient's
// primary caretaker (20260811000000_create_patient_always_primary.sql);
// handing that off is offered right afterwards, in place, via
// PatientCreatedBody.
export function CreatePatientSheet({ visible, onClose, onCreated }: CreatePatientSheetProps) {
  const [values, setValues] = useState<PatientCreateValues>(EMPTY_PATIENT_CREATE_VALUES);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  // The just-created patient, while the handoff prompt is up. onCreated()
  // isn't called until the user answers it — it remounts the tab tree, so
  // this sheet wouldn't survive to ask.
  const [created, setCreated] = useState<Patient | null>(null);

  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const accent = useThemeColor({}, 'accent');
  const danger = useThemeColor({}, 'danger');

  useEffect(() => {
    if (visible) {
      setValues(EMPTY_PATIENT_CREATE_VALUES);
      setErrorMessage(null);
      setSubmitting(false);
      setCreated(null);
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
    setCreated(data);
  };

  if (created) {
    return (
      // No onClose escape hatch here: the patient already exists, so
      // dismissing without answering would leave the caller's list stale
      // until the next refetch. "I'll do this later" is the dismissal.
      <BottomSheet visible={visible} onClose={() => onCreated(created, { invite: false })}>
        <PatientCreatedBody
          patientName={created.name}
          onInvite={() => onCreated(created, { invite: true })}
          onDismiss={() => onCreated(created, { invite: false })}
        />
      </BottomSheet>
    );
  }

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
