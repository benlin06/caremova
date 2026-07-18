import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import { PillSelect } from '@/components/ui/pill-select';
import { useThemeColor } from '@/hooks/use-theme-color';

type IntakeType = 'food' | 'fluid';
type IntakeAmount = 'all' | 'most' | 'some' | 'none';

type LogIntakeSheetProps = {
  visible: boolean;
  onClose: () => void;
  onConfirm: (
    type: IntakeType,
    amount: IntakeAmount,
    notes?: string
  ) => Promise<{ error: string | null }>;
};

const TYPE_OPTIONS: { value: IntakeType; label: string }[] = [
  { value: 'food', label: 'Food' },
  { value: 'fluid', label: 'Fluid' },
];

const AMOUNT_OPTIONS: { value: IntakeAmount; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'most', label: 'Most' },
  { value: 'some', label: 'Some' },
  { value: 'none', label: 'None' },
];

export function LogIntakeSheet({ visible, onClose, onConfirm }: LogIntakeSheetProps) {
  const [type, setType] = useState<IntakeType | null>(null);
  const [amount, setAmount] = useState<IntakeAmount | null>(null);
  const [notes, setNotes] = useState('');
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
      setType(null);
      setAmount(null);
      setNotes('');
      setErrorMessage(null);
    }
  }, [visible]);

  const handleConfirm = async () => {
    if (!type || !amount) return;
    setSubmitting(true);
    setErrorMessage(null);
    const { error } = await onConfirm(type, amount, notes.trim() || undefined);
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
        <Text style={[styles.title, { color: text }]}>Log Intake</Text>

        <View style={styles.section}>
          <Text style={[styles.label, { color: muted }]}>Type</Text>
          <PillSelect options={TYPE_OPTIONS} value={type} onChange={setType} disabled={submitting} />
        </View>

        <View style={styles.section}>
          <Text style={[styles.label, { color: muted }]}>Amount</Text>
          <PillSelect
            options={AMOUNT_OPTIONS}
            value={amount}
            onChange={setAmount}
            disabled={submitting}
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
          disabled={submitting || !type || !amount}
          style={({ pressed }) => [
            styles.confirmButton,
            { backgroundColor: accent },
            (pressed || submitting || !type || !amount) && styles.dim,
          ]}>
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.confirmText}>Log Intake</Text>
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
