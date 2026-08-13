import { createElement, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useThemeColor } from '@/hooks/use-theme-color';
import { formatTimeLabel, normalizeTime } from '@/lib/medication-schedule';
import type { ReminderTimesFieldProps } from '@/components/shift/reminder-times-field';

function addTime(times: string[], candidate: string): string[] {
  const normalized = normalizeTime(candidate);
  if (!normalized || times.includes(normalized)) return times;
  return [...times, normalized].sort();
}

// Web variant: a real <input type="time"> (created via createElement, like
// date-time-field.web.tsx, since react-native-web's TextInput can't render
// type="time") feeding an Add button. The chips list is shared RN markup.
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
        {createElement('input', {
          type: 'time',
          value: draft,
          disabled,
          'aria-label': 'Reminder time',
          onChange: (e: { target: { value: string } }) => setDraft(e.target.value),
          style: {
            flex: 1,
            border: `1px solid ${border}`,
            borderRadius: 12,
            padding: '14px',
            fontSize: 15,
            color: text,
            backgroundColor: surface,
            fontFamily: 'inherit',
            boxSizing: 'border-box',
          },
        })}
        <Pressable
          onPress={commit}
          disabled={disabled || !draft}
          style={({ pressed }) => [
            styles.addButton,
            { borderColor: accent },
            (pressed || disabled || !draft) && styles.dim,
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
    alignItems: 'stretch',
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
