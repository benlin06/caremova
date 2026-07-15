import { StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type ToastProps = {
  message: string | null;
};

// A brief, self-dismissing confirmation banner. Visibility/timing is owned
// by the caller (see useToast) so multiple actions can share one host.
export function Toast({ message }: ToastProps) {
  const insets = useSafeAreaInsets();
  if (!message) return null;

  return (
    <Text style={[styles.toast, { bottom: insets.bottom + 24 }]} pointerEvents="none">
      {message}
    </Text>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    left: 24,
    right: 24,
    backgroundColor: 'rgba(28,28,30,0.92)',
    color: '#fff',
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 14,
    overflow: 'hidden',
  },
});
