import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { useThemeColor } from '@/hooks/use-theme-color';
import { formatTimeLabel, normalizeTime } from '@/lib/medication-schedule';

export type ReminderTimesFieldProps = {
  times: string[];
  onChange: (times: string[]) => void;
  disabled?: boolean;
};

function addTime(times: string[], candidate: string): string[] {
  const normalized = normalizeTime(candidate);
  if (!normalized || times.includes(normalized)) return times;
  return [...times, normalized].sort();
}

// Native variant: a plain "HH:MM" text field (no datetime picker dependency,
// matching date-time-field.tsx's approach). Metro serves
// reminder-times-field.web.tsx on web, which uses <input type="time">.
export function ReminderTimesField({ times, onChange, disabled }: ReminderTimesFieldProps) {
  const [draft, setDraft] = useState('');
  const muted = useThemeColor({}, 'muted');
  const text = useThemeColor({}, 'text');
  const border = useThemeColor({}, 'border');
  const surface = useThemeColor({}, 'surface');
  const accent = useThemeColor({}, 'accent');

  const commit = () => {
    const next = addTime(times, draft);
    if (next !== times) onChange(next);
    setDraft('');
  };

  return (
    <View style={styles.wrap}>
      <Text style={[styles.label, { color: muted }]}>Dose times</Text>
      <Text style={[styles.hint, { color: muted }]}>
        When each dose is due on the days this medication is scheduled — leave blank if it
        doesn&apos;t have a fixed time. A reminder fires at each one.
      </Text>
      {times.length > 0 && (
        <View style={styles.chips}>
          {times.map((time) => (
            <Pressable
              key={time}
              onPress={() => onChange(times.filter((t) => t !== time))}
              disabled={disabled}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${formatTimeLabel(time)}`}
              style={({ pressed }) => [
                styles.chip,
                { backgroundColor: surface, borderColor: border },
                pressed && styles.dim,
              ]}>
              <Text style={[styles.chipText, { color: text }]}>{formatTimeLabel(time)}</Text>
              <Text style={[styles.chipRemove, { color: muted }]}>✕</Text>
            </Pressable>
          ))}
        </View>
      )}
      <View style={styles.addRow}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={commit}
          editable={!disabled}
          placeholder="HH:MM (24h)"
          placeholderTextColor={muted}
          keyboardType="numbers-and-punctuation"
          style={[styles.input, { color: text, borderColor: border, backgroundColor: surface }]}
        />
        <Pressable
          onPress={commit}
          disabled={disabled || !draft.trim()}
          style={({ pressed }) => [
            styles.addButton,
            { borderColor: accent },
            (pressed || disabled || !draft.trim()) && styles.dim,
          ]}>
          <Text style={[styles.addButtonText, { color: accent }]}>Add</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 8,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  hint: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: -4,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 18,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  chipText: {
    fontSize: 14,
    fontWeight: '600',
  },
  chipRemove: {
    fontSize: 12,
  },
  addRow: {
    flexDirection: 'row',
    gap: 10,
  },
  input: {
    flex: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 14,
    fontSize: 15,
  },
  addButton: {
    borderWidth: 2,
    borderRadius: 12,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addButtonText: {
    fontSize: 15,
    fontWeight: '700',
  },
  dim: {
    opacity: 0.6,
  },
});
