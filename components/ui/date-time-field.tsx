import { StyleSheet, Text, TextInput, View } from 'react-native';

import { useThemeColor } from '@/hooks/use-theme-color';

export type DateTimeFieldProps = {
  value: Date;
  onChange: (date: Date) => void;
  disabled?: boolean;
};

function pad(n: number) {
  return String(n).padStart(2, '0');
}

// Native fallback (no datetime-local input available): plain date/time text
// fields, parsed on blur. Metro picks date-time-field.web.tsx over this file
// when bundling for web, where a real <input type="datetime-local"> is used.
export function DateTimeField({ value, onChange, disabled }: DateTimeFieldProps) {
  const border = useThemeColor({}, 'border');
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const surface = useThemeColor({}, 'surface');

  const dateText = `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
  const timeText = `${pad(value.getHours())}:${pad(value.getMinutes())}`;

  const applyDate = (next: string) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(next);
    if (!match) return;
    const updated = new Date(value);
    updated.setFullYear(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    if (!Number.isNaN(updated.getTime())) onChange(updated);
  };

  const applyTime = (next: string) => {
    const match = /^(\d{2}):(\d{2})$/.exec(next);
    if (!match) return;
    const updated = new Date(value);
    updated.setHours(Number(match[1]), Number(match[2]), 0, 0);
    if (!Number.isNaN(updated.getTime())) onChange(updated);
  };

  return (
    <View style={styles.row}>
      <View style={styles.field}>
        <Text style={[styles.label, { color: muted }]}>Date</Text>
        <TextInput
          defaultValue={dateText}
          onEndEditing={(e) => applyDate(e.nativeEvent.text)}
          editable={!disabled}
          placeholder="YYYY-MM-DD"
          placeholderTextColor={muted}
          style={[styles.input, { color: text, borderColor: border, backgroundColor: surface }]}
        />
      </View>
      <View style={styles.field}>
        <Text style={[styles.label, { color: muted }]}>Time (24h)</Text>
        <TextInput
          defaultValue={timeText}
          onEndEditing={(e) => applyTime(e.nativeEvent.text)}
          editable={!disabled}
          placeholder="HH:MM"
          placeholderTextColor={muted}
          style={[styles.input, { color: text, borderColor: border, backgroundColor: surface }]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  field: {
    flex: 1,
    gap: 6,
  },
  label: {
    fontSize: 12,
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
});
