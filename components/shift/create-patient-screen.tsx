import { useState } from 'react';
import { useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import type { MyPatientMembership } from '@/hooks/use-patient';
import { useThemeColor } from '@/hooks/use-theme-color';
import { supabase } from '@/lib/supabase';

type CreatePatientScreenProps = {
  onCreated: () => void;
  archivedPatients?: MyPatientMembership[];
};

export function CreatePatientScreen({ onCreated, archivedPatients = [] }: CreatePatientScreenProps) {
  const router = useRouter();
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
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {archivedPatients.length > 0 && (
          <View style={styles.archivedSection}>
            <Text style={[styles.archivedTitle, { color: muted }]}>Archived Patients</Text>
            <View style={[styles.archivedCard, { backgroundColor: surface, borderColor: border }]}>
              {archivedPatients.map((entry, i) => (
                <Pressable
                  key={entry.patientId}
                  onPress={() =>
                    router.push({
                      pathname: '/archived-patient',
                      params: { id: entry.patientId, name: entry.patient.name },
                    })
                  }
                  style={({ pressed }) => [
                    styles.archivedRow,
                    i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: border },
                    pressed && styles.dim,
                  ]}>
                  <Text style={[styles.archivedRowLabel, { color: text }]}>{entry.patient.name}</Text>
                  <Text style={[styles.archivedRowMeta, { color: muted }]}>View</Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}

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
      </ScrollView>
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
  archivedSection: {
    gap: 8,
    marginBottom: 12,
  },
  archivedTitle: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  archivedCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    paddingHorizontal: 4,
  },
  archivedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 12,
  },
  archivedRowLabel: {
    fontSize: 15,
    fontWeight: '600',
  },
  archivedRowMeta: {
    fontSize: 14,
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
