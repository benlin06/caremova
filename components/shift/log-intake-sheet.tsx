import { useEffect, useState } from 'react';
import { ActivityIndicator, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import { PillSelect } from '@/components/ui/pill-select';
import { useThemeColor } from '@/hooks/use-theme-color';

type IntakeType = 'food' | 'fluid';
type IntakeAmount = 'all' | 'most' | 'some' | 'none' | 'few_sips' | 'partial_cup' | 'full_cup' | 'multiple_cups';

type LogIntakeSheetProps = {
  visible: boolean;
  // Previously logged items for this patient, newest-used first. Same idea
  // as the Log Activity name chips: built from what this household actually
  // eats and drinks rather than a curated list, so it's useful on day two
  // and empty (harmlessly) on day one.
  itemSuggestions: string[];
  onClose: () => void;
  onConfirm: (
    type: IntakeType,
    amount: IntakeAmount,
    item?: string,
    notes?: string
  ) => Promise<{ error: string | null }>;
};

const TYPE_OPTIONS: { value: IntakeType; label: string }[] = [
  { value: 'food', label: 'Food' },
  { value: 'fluid', label: 'Fluid' },
];

const FOOD_AMOUNT_OPTIONS: { value: IntakeAmount; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'most', label: 'Most' },
  { value: 'some', label: 'Some' },
  { value: 'none', label: 'None' },
];

// A fraction of an unspecified serving doesn't say much for a drink — a cup
// count is what's actually worth recording, from a token amount up through
// "kept refilling it".
const FLUID_AMOUNT_OPTIONS: { value: IntakeAmount; label: string }[] = [
  { value: 'few_sips', label: 'A few sips' },
  { value: 'partial_cup', label: 'Partial cup' },
  { value: 'full_cup', label: 'Full cup' },
  { value: 'multiple_cups', label: 'Multiple cups' },
];

// Offered before this patient has any history to draw on, and split by type
// so picking Fluid doesn't suggest Toast. Tapping one only fills the field —
// anything else can still be typed straight in.
const STARTER_ITEMS: Record<IntakeType, string[]> = {
  food: ['Breakfast', 'Lunch', 'Dinner', 'Snack', 'Soup', 'Toast'],
  fluid: ['Water', 'Tea', 'Coffee', 'Juice', 'Milk', 'Squash'],
};

export function LogIntakeSheet({
  visible,
  itemSuggestions,
  onClose,
  onConfirm,
}: LogIntakeSheetProps) {
  const [type, setType] = useState<IntakeType | null>(null);
  const [amount, setAmount] = useState<IntakeAmount | null>(null);
  const [item, setItem] = useState('');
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
      setItem('');
      setNotes('');
      setErrorMessage(null);
    }
  }, [visible]);

  const trimmedItem = item.trim();

  // The patient's own history first, topped up with the starters for
  // whichever type is selected — deduped case-insensitively so "water" and
  // "Water" don't both take a chip, the way the activity chips do it.
  const chips: string[] = [];
  const seen = new Set<string>();
  for (const suggestion of [...itemSuggestions, ...(type ? STARTER_ITEMS[type] : [])]) {
    const key = suggestion.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    chips.push(suggestion.trim());
    if (chips.length === 8) break;
  }

  const handleConfirm = async () => {
    if (!type || !amount) return;
    Keyboard.dismiss();
    setSubmitting(true);
    setErrorMessage(null);
    const { error } = await onConfirm(
      type,
      amount,
      trimmedItem || undefined,
      notes.trim() || undefined
    );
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
          <PillSelect
            options={TYPE_OPTIONS}
            value={type}
            onChange={(value) => {
              // Food and fluid use different amount scales — a prior
              // selection from one doesn't mean anything on the other.
              setType(value);
              setAmount(null);
            }}
            disabled={submitting}
          />
        </View>

        <View style={styles.section}>
          <Text style={[styles.label, { color: muted }]}>
            {type === 'fluid' ? 'Drink' : type === 'food' ? 'Food' : 'What'}{' '}
            <Text style={styles.optional}>(optional)</Text>
          </Text>
          {chips.length > 0 && (
            <View style={styles.chipRow}>
              {chips.map((suggestion) => {
                const active = trimmedItem.toLowerCase() === suggestion.toLowerCase();
                return (
                  <Pressable
                    key={suggestion}
                    onPress={() => {
                      Keyboard.dismiss();
                      setItem(active ? '' : suggestion);
                    }}
                    disabled={submitting}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={({ pressed }) => [
                      styles.chip,
                      {
                        backgroundColor: active ? accent : surface,
                        borderColor: active ? accent : border,
                      },
                      (pressed || submitting) && styles.dim,
                    ]}>
                    <Text style={[styles.chipText, { color: active ? '#fff' : text }]}>
                      {suggestion}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}
          <TextInput
            style={[styles.input, { color: text, borderColor: border, backgroundColor: surface }]}
            placeholder={type === 'fluid' ? 'e.g. Water, Tea' : 'e.g. Soup, Toast'}
            placeholderTextColor={muted}
            value={item}
            onChangeText={setItem}
            editable={!submitting}
          />
        </View>

        <View style={styles.section}>
          <Text style={[styles.label, { color: muted }]}>Amount</Text>
          <PillSelect
            options={type === 'fluid' ? FLUID_AMOUNT_OPTIONS : FOOD_AMOUNT_OPTIONS}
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
  optional: {
    fontWeight: '400',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 18,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  chipText: {
    fontSize: 14,
    fontWeight: '600',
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
