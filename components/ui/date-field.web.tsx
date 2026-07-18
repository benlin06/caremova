import { createElement } from 'react';

import { useThemeColor } from '@/hooks/use-theme-color';
import type { DateFieldProps } from '@/components/ui/date-field';

// See date-time-field.web.tsx for why this is a raw DOM node rather than
// react-native-web's TextInput (which hardcodes its own `type` attribute).
export function DateField({ value, onChange, disabled }: DateFieldProps) {
  const border = useThemeColor({}, 'border');
  const text = useThemeColor({}, 'text');
  const surface = useThemeColor({}, 'surface');

  return createElement('input', {
    type: 'date',
    value: value ?? '',
    disabled,
    onChange: (e: { target: { value: string } }) => {
      onChange(e.target.value || null);
    },
    style: {
      border: `1px solid ${border}`,
      borderRadius: 12,
      padding: '14px',
      fontSize: 15,
      color: text,
      backgroundColor: surface,
      width: '100%',
      boxSizing: 'border-box',
      fontFamily: 'inherit',
    },
  });
}
