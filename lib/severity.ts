import { Colors } from '@/constants/theme';
import type { Severity } from '@/hooks/use-shift-screen';

export const SEVERITY_LABEL: Record<Severity, string> = {
  low: 'Low',
  med: 'Medium',
  high: 'High',
};

export function getSeverityColor(colors: typeof Colors.light, severity: Severity) {
  if (severity === 'high') return colors.danger;
  if (severity === 'med') return colors.warning;
  return colors.muted;
}
