import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import { PillSelect } from '@/components/ui/pill-select';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import type { CheckInStatus } from '@/hooks/use-shift-screen';
import { useThemeColor } from '@/hooks/use-theme-color';
import { getStatusColor } from '@/lib/status';

type CheckInSheetProps = {
  visible: boolean;
  onClose: () => void;
  onConfirm: (status: CheckInStatus, notes: string) => Promise<{ error: string | null }>;
};

export function CheckInSheet({ visible, onClose, onConfirm }: CheckInSheetProps) {
  const [status, setStatus] = useState<CheckInStatus | null>(null);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const scheme = useColorScheme() ?? 'light';
  const colors = Colors[scheme];
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const surface = useThemeColor({}, 'surface');
  const accent = useThemeColor({}, 'accent');
  const danger = useThemeColor({}, 'danger');

  useEffect(() => {
    if (visible) {
      setStatus(null);
      setNotes('');
      setErrorMessage(null);
    }
  }, [visible]);

  const statusOptions = (['Good', 'Fair', 'Concerning', 'Urgent'] as CheckInStatus[]).map((value) => ({
    value,
    label: value,
    color: getStatusColor(colors, value),
  }));

  const handleConfirm = async () => {
    if (!status) return;
    setSubmitting(true);
    setErrorMessage(null);
    const { error } = await onConfirm(status, notes.trim());
    setSubmitting(false);
    if (error) {
      setErrorMessage(error);
      return;
    }
    onClose();
  };

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={styles.content}>
        <Text style={[styles.title, { color: text }]}>Check In</Text>
        <Text style={[styles.subtitle, { color: muted }]}>
          Record the patient&apos;s current status. Notes are optional.
        </Text>

        <View style={styles.section}>
          <Text style={[styles.label, { color: muted }]}>Status</Text>
          <PillSelect
            options={statusOptions}
            value={status}
            onChange={setStatus}
            disabled={submitting}
            allowDeselect
          />
        </View>

        <TextInput
          style={[styles.input, { color: text, borderColor: border, backgroundColor: surface }]}
          placeholder="Notes (optional)"
          placeholderTextColor={muted}
          value={notes}
          onChangeText={setNotes}
          editable={!submitting}
        />

        {errorMessage && <Text style={[styles.error, { color: danger }]}>{errorMessage}</Text>}

        <Pressable
          onPress={handleConfirm}
          disabled={submitting || !status}
          style={({ pressed }) => [
            styles.confirmButton,
            { backgroundColor: accent },
            (pressed || submitting || !status) && styles.dim,
          ]}>
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.confirmText}>Check In</Text>
          )}
        </Pressable>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: 8,
    gap: 16,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 19,
    marginTop: -8,
  },
  section: {
    gap: 8,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 14,
    fontSize: 15,
  },
  error: {
    fontSize: 14,
  },
  confirmButton: {
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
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
