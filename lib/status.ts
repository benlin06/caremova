import { Colors } from '@/constants/theme';
import type { CheckInStatus } from '@/hooks/use-shift-screen';

export function getStatusColor(colors: typeof Colors.light, status: CheckInStatus) {
  if (status === 'Urgent') return colors.danger;
  if (status === 'Concerning') return colors.warning;
  if (status === 'Fair') return colors.muted;
  return colors.accent;
}
