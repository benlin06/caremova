import { createElement } from 'react';

import { useThemeColor } from '@/hooks/use-theme-color';
import type { DateTimeFieldProps } from '@/components/ui/date-time-field';

function pad(n: number) {
  return String(n).padStart(2, '0');
}

// "YYYY-MM-DDTHH:mm" in local time, as <input type="datetime-local"> expects.
function toLocalInputValue(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

// react-native-web's TextInput hardcodes its own `type` attribute (text/
// email/tel/...), so it can't be coerced into rendering type="datetime-local".
// Rendered as a raw DOM node instead (created via createElement, not JSX, so
// this still type-checks under the project's react-native JSX namespace) to
// get a real native browser date/time picker on web.
export function DateTimeField({ value, onChange, disabled }: DateTimeFieldProps) {
  const border = useThemeColor({}, 'border');
  const text = useThemeColor({}, 'text');
  const surface = useThemeColor({}, 'surface');

  return createElement('input', {
    type: 'datetime-local',
    value: toLocalInputValue(value),
    disabled,
    onChange: (e: { target: { value: string } }) => {
      const next = e.target.value;
      if (!next) return;
      const parsed = new Date(next);
      if (!Number.isNaN(parsed.getTime())) onChange(parsed);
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
