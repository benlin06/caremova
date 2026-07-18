import { StyleSheet, TextInput } from 'react-native';

import { useThemeColor } from '@/hooks/use-theme-color';

export type DateFieldProps = {
  value: string | null;
  onChange: (isoDate: string | null) => void;
  disabled?: boolean;
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// Native fallback: a plain YYYY-MM-DD text field, parsed on blur. Metro
// picks date-field.web.tsx over this file when bundling for web, where a
// real <input type="date"> is used.
export function DateField({ value, onChange, disabled }: DateFieldProps) {
  const border = useThemeColor({}, 'border');
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const surface = useThemeColor({}, 'surface');

  return (
    <TextInput
      defaultValue={value ?? ''}
      onEndEditing={(e) => {
        const next = e.nativeEvent.text.trim();
        if (next === '') {
          onChange(null);
          return;
        }
        if (DATE_RE.test(next)) onChange(next);
      }}
      editable={!disabled}
      placeholder="YYYY-MM-DD"
      placeholderTextColor={muted}
      style={[styles.input, { color: text, borderColor: border, backgroundColor: surface }]}
    />
  );
}

const styles = StyleSheet.create({
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 14,
    fontSize: 15,
  },
});
