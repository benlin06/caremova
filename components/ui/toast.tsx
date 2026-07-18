import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { ToastAction } from '@/hooks/use-toast';

type ToastProps = {
  message: string | null;
  action?: ToastAction | null;
};

// A brief, self-dismissing confirmation banner. Visibility/timing is owned
// by the caller (see useToast) so multiple actions can share one host. An
// optional action (e.g. "Undo") stays tappable for as long as the toast is
// visible — the caller decides how long that grace period lasts.
export function Toast({ message, action }: ToastProps) {
  const insets = useSafeAreaInsets();
  if (!message) return null;

  return (
    <View style={[styles.toast, { bottom: insets.bottom + 24 }]} pointerEvents="box-none">
      <Text style={styles.text} pointerEvents="none">
        {message}
      </Text>
      {action && (
        <Pressable onPress={action.onPress} hitSlop={8} style={styles.actionButton}>
          <Text style={styles.actionText}>{action.label}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    left: 24,
    right: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    backgroundColor: 'rgba(28,28,30,0.92)',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 14,
    overflow: 'hidden',
  },
  text: {
    flexShrink: 1,
    color: '#fff',
    fontSize: 15,
    fontWeight: '600',
  },
  actionButton: {
    paddingVertical: 4,
    paddingHorizontal: 4,
  },
  actionText: {
    color: '#7fd6c0',
    fontSize: 15,
    fontWeight: '700',
  },
});
