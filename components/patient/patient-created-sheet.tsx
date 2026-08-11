import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import { useThemeColor } from '@/hooks/use-theme-color';

type PatientCreatedBodyProps = {
  patientName: string;
  // "Invite someone so I can hand this over." Both call sites route this to
  // the Patient tab with the invite sheet already open.
  onInvite: () => void;
  onDismiss: () => void;
};

// Shown immediately after create_patient() succeeds, from both entry points
// (the zero-patients onboarding screen and the add-another-patient sheet).
//
// This is the replacement for the role picker that used to sit in the create
// form. Choosing "caretaker" or "family" there produced a patient with no
// primary caretaker and no way to repair it from inside the app
// (20260811000000_create_patient_always_primary.sql). The need behind that
// picker was real, though — the person who sets a care team up often isn't
// the person who runs it — so it reappears here, in the order that actually
// works: you're primary now, invite the person who should run it, hand the
// role over. The team is never without a primary caretaker at any point in
// that sequence.
//
// Exported as a bare body as well as a sheet because CreatePatientSheet is
// already inside a BottomSheet and swaps to this content in place. Stacking
// a second native <Modal> on top of an open one is the touch-responder
// hazard documented in transfer-primary-sheet.tsx.
export function PatientCreatedBody({
  patientName,
  onInvite,
  onDismiss,
}: PatientCreatedBodyProps) {
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const accent = useThemeColor({}, 'accent');

  return (
    <View style={styles.content}>
      <Text style={[styles.title, { color: text }]}>{patientName} is set up</Text>
      <Text style={[styles.subtitle, { color: muted }]}>
        You&apos;re {patientName}&apos;s primary caretaker, so you can invite the rest of the team,
        edit patient details and manage medications.
      </Text>
      <Text style={[styles.subtitle, { color: muted }]}>
        Setting this up on someone else&apos;s behalf? Invite them now, then use Transfer Primary
        Caretaker on the Patient tab to hand the role over.
      </Text>

      <View style={[styles.actions, { borderTopColor: border }]}>
        <Pressable
          onPress={onInvite}
          style={({ pressed }) => [
            styles.primaryButton,
            { backgroundColor: accent },
            pressed && styles.dim,
          ]}>
          <Text style={styles.primaryButtonText}>Invite Someone</Text>
        </Pressable>
        <Pressable
          onPress={onDismiss}
          style={({ pressed }) => [styles.secondaryButton, pressed && styles.dim]}>
          <Text style={[styles.secondaryButtonText, { color: accent }]}>
            I&apos;ll do this later
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

// The same content as its own sheet, for callers that aren't already inside
// one (the full-screen onboarding flow).
export function PatientCreatedSheet({
  visible,
  ...bodyProps
}: PatientCreatedBodyProps & { visible: boolean }) {
  return (
    <BottomSheet visible={visible} onClose={bodyProps.onDismiss}>
      <PatientCreatedBody {...bodyProps} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: 8,
    gap: 10,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 20,
  },
  actions: {
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: 8,
    paddingTop: 16,
    gap: 8,
  },
  primaryButton: {
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
  },
  primaryButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  secondaryButton: {
    alignItems: 'center',
    paddingVertical: 12,
  },
  secondaryButtonText: {
    fontSize: 15,
    fontWeight: '600',
  },
  dim: {
    opacity: 0.6,
  },
});
