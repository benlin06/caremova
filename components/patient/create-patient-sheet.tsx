import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import type { Patient } from '@/hooks/use-patient';
import { useThemeColor } from '@/hooks/use-theme-color';
import { supabase } from '@/lib/supabase';

type CreatePatientSheetProps = {
  visible: boolean;
  onClose: () => void;
  onCreated: (patient: Patient) => void | Promise<void>;
};

// Same fields/RPC as components/shift/create-patient-screen.tsx (the
// zero-patients onboarding flow) — create_patient() has no "only if the
// caller has no patients yet" gate, so it's safe to call again here for an
// existing user adding an additional patient. The caller becomes the new
// patient's primary_caretaker either way.
export function CreatePatientSheet({ visible, onClose, onCreated }: CreatePatientSheetProps) {
  const [name, setName] = useState('');
  const [dob, setDob] = useState('');
  const [primaryConditions, setPrimaryConditions] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const surface = useThemeColor({}, 'surface');
  const accent = useThemeColor({}, 'accent');
  const danger = useThemeColor({}, 'danger');

  useEffect(() => {
    if (visible) {
      setName('');
      setDob('');
      setPrimaryConditions('');
      setErrorMessage(null);
      setSubmitting(false);
    }
  }, [visible]);

  const handleCreate = async () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setErrorMessage('Patient name is required.');
      return;
    }
    setSubmitting(true);
    setErrorMessage(null);
    const { data, error } = await supabase.rpc('create_patient', {
      p_name: trimmedName,
      p_dob: dob.trim() || null,
      p_primary_conditions: primaryConditions.trim() || null,
    });
    setSubmitting(false);
    if (error) {
      setErrorMessage(error.message);
      return;
    }
    await onCreated(data as Patient);
  };

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={styles.content}>
        <Text style={[styles.title, { color: text }]}>Add a Patient</Text>
        <Text style={[styles.subtitle, { color: muted }]}>
          You&apos;ll be set as their primary caretaker.
        </Text>

        <TextInput
          style={[styles.input, { color: text, borderColor: border, backgroundColor: surface }]}
          placeholder="Patient name"
          placeholderTextColor={muted}
          value={name}
          onChangeText={setName}
          editable={!submitting}
        />
        <TextInput
          style={[styles.input, { color: text, borderColor: border, backgroundColor: surface }]}
          placeholder="Date of birth (YYYY-MM-DD)"
          placeholderTextColor={muted}
          value={dob}
          onChangeText={setDob}
          editable={!submitting}
        />
        <TextInput
          style={[
            styles.input,
            styles.multiline,
            { color: text, borderColor: border, backgroundColor: surface },
          ]}
          placeholder="Primary conditions"
          placeholderTextColor={muted}
          value={primaryConditions}
          onChangeText={setPrimaryConditions}
          multiline
          numberOfLines={3}
          textAlignVertical="top"
          editable={!submitting}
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
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 14,
    fontSize: 15,
  },
  multiline: {
    minHeight: 90,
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
