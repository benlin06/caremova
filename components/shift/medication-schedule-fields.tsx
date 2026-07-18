import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PillSelect } from '@/components/ui/pill-select';
import { useThemeColor } from '@/hooks/use-theme-color';
import { DAY_LABELS, type MedicationFrequency } from '@/lib/medication-schedule';

type MedicationScheduleFieldsProps = {
  frequency: MedicationFrequency;
  onFrequencyChange: (frequency: MedicationFrequency) => void;
  days: number[];
  onDaysChange: (days: number[]) => void;
  disabled?: boolean;
};

const FREQUENCY_OPTIONS: { value: MedicationFrequency; label: string }[] = [
  { value: 'daily', label: 'Every day' },
  { value: 'weekly', label: 'Specific days' },
];

export function MedicationScheduleFields({
  frequency,
  onFrequencyChange,
  days,
  onDaysChange,
  disabled,
}: MedicationScheduleFieldsProps) {
  const muted = useThemeColor({}, 'muted');
  const text = useThemeColor({}, 'text');
  const border = useThemeColor({}, 'border');
  const surface = useThemeColor({}, 'surface');
  const accent = useThemeColor({}, 'accent');

  const toggleDay = (day: number) => {
    onDaysChange(days.includes(day) ? days.filter((d) => d !== day) : [...days, day]);
  };

  return (
    <View style={styles.wrap}>
      <Text style={[styles.label, { color: muted }]}>Frequency</Text>
      <PillSelect
        options={FREQUENCY_OPTIONS}
        value={frequency}
        onChange={(value) => value && onFrequencyChange(value)}
        disabled={disabled}
      />
      {frequency === 'weekly' && (
        <View style={styles.daysRow}>
          {DAY_LABELS.map((label, day) => {
            const selected = days.includes(day);
            return (
              <Pressable
                key={label}
                onPress={() => toggleDay(day)}
                disabled={disabled}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                style={({ pressed }) => [
                  styles.dayChip,
                  {
                    backgroundColor: selected ? accent : surface,
                    borderColor: selected ? accent : border,
                  },
                  (pressed || disabled) && styles.dim,
                ]}>
                <Text style={[styles.dayLabel, { color: selected ? '#fff' : text }]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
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
  daysRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  dayChip: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 18,
    paddingVertical: 8,
    paddingHorizontal: 10,
    minWidth: 42,
    alignItems: 'center',
  },
  dim: {
    opacity: 0.7,
  },
  dayLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
});
