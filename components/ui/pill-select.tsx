import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useThemeColor } from '@/hooks/use-theme-color';

type PillOption<T extends string> = {
  value: T;
  label: string;
  color?: string;
};

type PillSelectProps<T extends string> = {
  options: PillOption<T>[];
  value: T | null;
  onChange: (value: T | null) => void;
  disabled?: boolean;
  allowDeselect?: boolean;
};

export function PillSelect<T extends string>({
  options,
  value,
  onChange,
  disabled,
  allowDeselect,
}: PillSelectProps<T>) {
  const surface = useThemeColor({}, 'surface');
  const border = useThemeColor({}, 'border');
  const text = useThemeColor({}, 'text');
  const accent = useThemeColor({}, 'accent');

  return (
    <View style={styles.row}>
      {options.map((option) => {
        const selected = option.value === value;
        const tint = option.color ?? accent;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(selected && allowDeselect ? null : option.value)}
            disabled={disabled}
            style={({ pressed }) => [
              styles.pill,
              {
                backgroundColor: selected ? tint : surface,
                borderColor: selected ? tint : border,
              },
              (pressed || disabled) && styles.dim,
            ]}>
            <Text style={[styles.label, { color: selected ? '#fff' : text }]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  pill: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 20,
    paddingVertical: 9,
    paddingHorizontal: 16,
  },
  dim: {
    opacity: 0.7,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
  },
});
