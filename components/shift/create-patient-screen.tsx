import { useState } from 'react';
import { useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PatientCreateFields } from '@/components/patient/patient-create-fields';
import { PatientCreatedSheet } from '@/components/patient/patient-created-sheet';
import { IconSymbol } from '@/components/ui/icon-symbol';
import type { MyPatientMembership } from '@/hooks/use-patient';
import { useThemeColor } from '@/hooks/use-theme-color';
import {
  createPatient,
  EMPTY_PATIENT_CREATE_VALUES,
  type PatientCreateValues,
} from '@/lib/create-patient';
import { useResponsiveLayout } from '@/lib/responsive';
import { supabase } from '@/lib/supabase';

type CreatePatientScreenProps = {
  onCreated: () => void | Promise<void>;
  archivedPatients?: MyPatientMembership[];
};

// Rendered by lib/patient-context.tsx whenever the signed-in user has zero
// active patients — both a brand-new signup and a primary_caretaker who just
// archived their only patient land here. Defaults to a choice ('choice'
// mode) rather than forcing the create form: a family member joining an
// existing care team via invite has nothing to create and shouldn't be
// pushed into minting a patient just to get past this screen. "Create a
// Patient" opts into 'create' mode; there's no equivalent action needed for
// "wait to be invited" beyond leaving this screen as-is.
function ArchivedPatientsList({ archivedPatients }: { archivedPatients: MyPatientMembership[] }) {
  const router = useRouter();
  const muted = useThemeColor({}, 'muted');
  const surface = useThemeColor({}, 'surface');
  const border = useThemeColor({}, 'border');
  const text = useThemeColor({}, 'text');

  if (archivedPatients.length === 0) return null;

  return (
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
  );
}

export function CreatePatientScreen({ onCreated, archivedPatients = [] }: CreatePatientScreenProps) {
  const [mode, setMode] = useState<'choice' | 'create'>('choice');
  const [values, setValues] = useState<PatientCreateValues>(EMPTY_PATIENT_CREATE_VALUES);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  // Set once creation succeeds. onCreated() is deliberately NOT called yet:
  // it resolves the patient context, which swaps this whole screen out for
  // the tab tree (lib/patient-context.tsx), so anything shown after it would
  // never be seen. The handoff prompt goes up first and calls onCreated()
  // when the user has answered it.
  const [createdName, setCreatedName] = useState<string | null>(null);

  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { contentWidthStyle } = useResponsiveLayout();
  const background = useThemeColor({}, 'background');
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const surface = useThemeColor({}, 'surface');
  const accent = useThemeColor({}, 'accent');
  const accentSoft = useThemeColor({}, 'accentSoft');
  const danger = useThemeColor({}, 'danger');

  const handleCreate = async () => {
    setSubmitting(true);
    setErrorMessage(null);
    const { data, error } = await createPatient(values);
    setSubmitting(false);
    if (error || !data) {
      setErrorMessage(error ?? 'Could not create the patient.');
      return;
    }
    setCreatedName(data.name);
  };

  // Both handoff-prompt answers have to await onCreated() before doing
  // anything else: until the patient context has refetched there is no tab
  // tree to navigate into.
  const handleCreatedDismiss = async () => {
    setCreatedName(null);
    await onCreated();
  };

  const handleCreatedInvite = async () => {
    setCreatedName(null);
    await onCreated();
    router.push({ pathname: '/patient', params: { invite: '1' } });
  };

  if (mode === 'choice') {
    return (
      <View style={[styles.screen, { backgroundColor: background, paddingTop: insets.top }]}>
        <ScrollView contentContainerStyle={[styles.content, contentWidthStyle]} keyboardShouldPersistTaps="handled">
          <ArchivedPatientsList archivedPatients={archivedPatients} />

          <Text style={[styles.title, { color: text }]}>Get started</Text>
          <Text style={[styles.subtitle, { color: muted }]}>
            You&apos;re not on a care team yet. Create a patient to start one, or sit tight if
            you&apos;re expecting an invite.
          </Text>

          <Pressable
            onPress={() => setMode('create')}
            style={({ pressed }) => [styles.choiceCard, { backgroundColor: accent }, pressed && styles.dim]}>
            <View style={styles.choiceCardText}>
              <Text style={styles.choiceCardTitle}>Create a Patient</Text>
              <Text style={styles.choiceCardSubtitle}>
                Start a new care team — you&apos;ll be its primary caretaker, and can hand that
                over once someone else is on it.
              </Text>
            </View>
            <IconSymbol name="chevron.right" size={20} color="#fff" />
          </Pressable>

          <View style={[styles.waitingCard, { backgroundColor: surface, borderColor: border }]}>
            <View style={[styles.waitingIcon, { backgroundColor: accentSoft }]}>
              <IconSymbol name="person.badge.plus" size={20} color={accent} />
            </View>
            <View style={styles.choiceCardText}>
              <Text style={[styles.waitingCardTitle, { color: text }]}>
                Waiting to be invited to a care team?
              </Text>
              <Text style={[styles.waitingCardSubtitle, { color: muted }]}>
                Ask your primary caretaker for an invite — it&apos;ll show up here as soon as
                they send it. Nothing else to do for now.
              </Text>
            </View>
          </View>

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

  return (
    <View style={[styles.screen, { backgroundColor: background, paddingTop: insets.top }]}>
      <View style={styles.createHeader}>
        <Pressable onPress={() => setMode('choice')} hitSlop={8} style={styles.createHeaderSide}>
          <IconSymbol name="chevron.left" size={22} color={accent} />
        </Pressable>
        <Text style={[styles.createHeaderTitle, { color: text }]} numberOfLines={1}>
          Create a Patient
        </Text>
        <View style={styles.createHeaderSide} />
      </View>
      <ScrollView contentContainerStyle={[styles.content, contentWidthStyle]} keyboardShouldPersistTaps="handled">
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
      </ScrollView>
      <PatientCreatedSheet
        visible={!!createdName}
        patientName={createdName ?? ''}
        onInvite={handleCreatedInvite}
        onDismiss={handleCreatedDismiss}
      />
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
  createHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingTop: 8,
    gap: 8,
  },
  createHeaderSide: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createHeaderTitle: {
    fontSize: 17,
    fontWeight: '700',
    flexShrink: 1,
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
  choiceCard: {
    borderRadius: 16,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  choiceCardText: {
    flexShrink: 1,
    gap: 4,
  },
  choiceCardTitle: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '700',
  },
  choiceCardSubtitle: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 13,
    lineHeight: 18,
  },
  waitingCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
  },
  waitingIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  waitingCardTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  waitingCardSubtitle: {
    fontSize: 13,
    lineHeight: 18,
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
