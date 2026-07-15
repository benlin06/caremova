import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import { useThemeColor } from '@/hooks/use-theme-color';

type EndShiftSheetProps = {
  visible: boolean;
  draft: string;
  onClose: () => void;
  onConfirm: (summary: string) => Promise<{ error: string | null }>;
};

export function EndShiftSheet({ visible, draft, onClose, onConfirm }: EndShiftSheetProps) {
  const [summary, setSummary] = useState(draft);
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
      setSummary(draft);
      setErrorMessage(null);
    }
  }, [visible, draft]);

  const handleConfirm = async () => {
    setSubmitting(true);
    setErrorMessage(null);
    const { error } = await onConfirm(summary.trim());
    setSubmitting(false);
    if (error) {
      setErrorMessage(error);
    }
  };

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={styles.content}>
        <Text style={[styles.title, { color: text }]}>End shift</Text>
        <Text style={[styles.subtitle, { color: muted }]}>
          Review the handoff note before you go — the next caretaker starts here.
        </Text>
        <TextInput
          style={[styles.input, { color: text, borderColor: border, backgroundColor: surface }]}
          value={summary}
          onChangeText={setSummary}
          multiline
          numberOfLines={5}
          textAlignVertical="top"
        />
        {errorMessage && <Text style={[styles.error, { color: danger }]}>{errorMessage}</Text>}
        <Pressable
          onPress={handleConfirm}
          disabled={submitting || summary.trim().length === 0}
          style={({ pressed }) => [
            styles.confirmButton,
            { backgroundColor: accent },
            (pressed || submitting || summary.trim().length === 0) && styles.dim,
          ]}>
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.confirmText}>Confirm & End Shift</Text>
          )}
        </Pressable>
        <Pressable onPress={onClose} style={styles.cancel} disabled={submitting}>
          <Text style={[styles.cancelText, { color: muted }]}>Keep shift active</Text>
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
    marginTop: -6,
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 14,
    fontSize: 15,
    lineHeight: 21,
    minHeight: 120,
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
  cancel: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  cancelText: {
    fontSize: 14,
    fontWeight: '500',
  },
});
