import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { useThemeColor } from '@/hooks/use-theme-color';
import { supabase } from '@/lib/supabase';

type CreatePatientScreenProps = {
  onCreated: () => void;
};

export function CreatePatientScreen({ onCreated }: CreatePatientScreenProps) {
  const [name, setName] = useState('');
  const [dob, setDob] = useState('');
  const [primaryConditions, setPrimaryConditions] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const background = useThemeColor({}, 'background');
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const surface = useThemeColor({}, 'surface');
  const accent = useThemeColor({}, 'accent');
  const danger = useThemeColor({}, 'danger');

  const handleCreate = async () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setErrorMessage('Patient name is required.');
      return;
    }
    setSubmitting(true);
    setErrorMessage(null);
    const { error } = await supabase.rpc('create_patient', {
      p_name: trimmedName,
      p_dob: dob.trim() || null,
      p_primary_conditions: primaryConditions.trim() || null,
    });
    setSubmitting(false);
    if (error) {
      setErrorMessage(error.message);
      return;
    }
    onCreated();
  };

  return (
    <View style={[styles.screen, { backgroundColor: background }]}>
      <View style={styles.content}>
        <Text style={[styles.title, { color: text }]}>Create a patient</Text>
        <Text style={[styles.subtitle, { color: muted }]}>
          You&apos;re not on a care team yet. Create a patient to get started — you&apos;ll be
          set as their primary caretaker.
        </Text>

        <TextInput
          style={[styles.input, { color: text, borderColor: border, backgroundColor: surface }]}
          placeholder="Patient name"
          placeholderTextColor={muted}
          value={name}
          onChangeText={setName}
        />
        <TextInput
          style={[styles.input, { color: text, borderColor: border, backgroundColor: surface }]}
          placeholder="Date of birth (YYYY-MM-DD)"
          placeholderTextColor={muted}
          value={dob}
          onChangeText={setDob}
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
        />

        {errorMessage && <Text style={[styles.error, { color: danger }]}>{errorMessage}</Text>}

        <Pressable
          onPress={handleCreate}
          disabled={submitting}
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: accent },
            (pressed || submitting) && styles.dim,
          ]}>
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>Create</Text>
          )}
        </Pressable>

        {/* Without this, an account that lands here (e.g. after declining
            every pending invite) has no way back to the sign-in screen —
            there's no tab bar yet to reach Profile's sign-out button from. */}
        <Pressable
          onPress={() => supabase.auth.signOut()}
          hitSlop={8}
          style={({ pressed }) => [styles.signOut, pressed && styles.dim]}>
          <Text style={[styles.signOutText, { color: muted }]}>Sign Out</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    padding: 24,
    gap: 12,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 21,
    marginBottom: 8,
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
  button: {
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 4,
  },
  dim: {
    opacity: 0.6,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  signOut: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  signOutText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
