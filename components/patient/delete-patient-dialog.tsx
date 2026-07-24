import { useEffect, useState } from 'react';
import { ActivityIndicator, Keyboard, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { useThemeColor } from '@/hooks/use-theme-color';

type DeletePatientDialogProps = {
  visible: boolean;
  patientName: string;
  onCancel: () => void;
  onConfirm: () => Promise<{ error: string | null }>;
};

// "Delete" here is actually an archive (patient.status -> 'archived', see
// deletePatient in hooks/use-patient.ts) — nothing is destroyed. Still
// requires typing the patient's name exactly before the button enables:
// there's no unarchive UI yet, so from this primary_caretaker's perspective
// it behaves like a real, hard-to-reverse removal even though the
// underlying data and the rest of the care team's access survive it.
export function DeletePatientDialog({ visible, patientName, onCancel, onConfirm }: DeletePatientDialogProps) {
  const [typedName, setTypedName] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const surface = useThemeColor({}, 'surface');
  const border = useThemeColor({}, 'border');
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const accent = useThemeColor({}, 'accent');
  const danger = useThemeColor({}, 'danger');

  useEffect(() => {
    if (visible) {
      setTypedName('');
      setDeleting(false);
      setErrorMessage(null);
    }
  }, [visible]);

  const matches = typedName.trim().length > 0 && typedName === patientName;

  const handleConfirm = async () => {
    if (!matches || deleting) return;
    setDeleting(true);
    setErrorMessage(null);
    const { error } = await onConfirm();
    setDeleting(false);
    if (error) setErrorMessage(error);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={deleting ? undefined : onCancel} accessibilityLabel="Dismiss" />
        <View style={[styles.card, { backgroundColor: surface, borderColor: border }]}>
          {/* Tapping anywhere in the card that isn't the input or a button
              (title, message, label) dismisses the keyboard without closing
              the dialog — same pattern as bottom-sheet.tsx and
              account-screen.tsx. Tapping the backdrop (outside the card)
              still cancels the whole dialog, unchanged. */}
          <Pressable onPress={Keyboard.dismiss}>
            <Text style={[styles.title, { color: danger }]}>Delete {patientName}?</Text>
            <Text style={[styles.message, { color: muted }]}>
              {patientName} will be removed from your patient list. Their medications, activity log,
              shifts, and messages stay intact and stay visible to anyone currently on the care team.
            </Text>
            <Text style={[styles.label, { color: muted }]}>
              Type <Text style={{ fontWeight: '700', color: text }}>{patientName}</Text> to confirm
            </Text>
          </Pressable>
          <TextInput
            style={[styles.input, { color: text, borderColor: border }]}
            value={typedName}
            onChangeText={setTypedName}
            placeholder={patientName}
            placeholderTextColor={muted}
            autoCapitalize="none"
            autoCorrect={false}
            editable={!deleting}
          />
          {errorMessage && <Text style={[styles.error, { color: danger }]}>{errorMessage}</Text>}
          <View style={styles.actions}>
            <Pressable
              onPress={onCancel}
              disabled={deleting}
              style={({ pressed }) => [styles.button, (pressed || deleting) && styles.dim]}>
              <Text style={[styles.buttonText, { color: accent }]}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={handleConfirm}
              disabled={!matches || deleting}
              style={({ pressed }) => [
                styles.deleteButton,
                { backgroundColor: danger },
                (pressed || !matches || deleting) && styles.dim,
              ]}>
              {deleting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.deleteButtonText}>Delete Patient</Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.4)',
    padding: 32,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
    padding: 20,
    gap: 10,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
  },
  message: {
    fontSize: 14,
    lineHeight: 19,
  },
  label: {
    fontSize: 13,
    marginTop: 4,
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    padding: 12,
    fontSize: 15,
  },
  error: {
    fontSize: 13,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 20,
    marginTop: 8,
  },
  button: {
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '600',
  },
  deleteButton: {
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteButtonText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
  },
  dim: {
    opacity: 0.6,
  },
});
