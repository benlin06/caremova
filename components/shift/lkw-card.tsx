import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import { useThemeColor } from '@/hooks/use-theme-color';
import type { LastKnownWell } from '@/hooks/use-shift-screen';
import { formatAbsolute, formatRelativePrecise } from '@/lib/format-time';

type LkwCardProps = {
  lastKnownWell: LastKnownWell | null;
};

export function LkwCard({ lastKnownWell }: LkwCardProps) {
  const [showAbsolute, setShowAbsolute] = useState(false);
  const [, forceTick] = useState(0);
  const surface = useThemeColor({}, 'surface');
  const accent = useThemeColor({}, 'accent');
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');

  // Keep the relative time ("2h 14m ago") live without a full data refetch.
  useEffect(() => {
    const id = setInterval(() => forceTick((n) => n + 1), 60000);
    return () => clearInterval(id);
  }, []);

  return (
    <Pressable
      onPress={() => setShowAbsolute((s) => !s)}
      style={[styles.card, { backgroundColor: surface, borderColor: accent }]}>
      <Text style={[styles.label, { color: muted }]}>Last known well</Text>
      {lastKnownWell ? (
        <>
          <Text style={[styles.value, { color: text }]}>
            {showAbsolute
              ? formatAbsolute(lastKnownWell.timestamp)
              : formatRelativePrecise(lastKnownWell.timestamp)}
          </Text>
          <Text style={[styles.hint, { color: muted }]}>
            {showAbsolute ? 'tap for relative time' : 'tap for exact time'}
          </Text>
        </>
      ) : (
        <Text style={[styles.value, { color: text }]}>Not logged yet</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 2,
    borderRadius: 16,
    padding: 16,
    gap: 2,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  value: {
    fontSize: 28,
    fontWeight: '700',
  },
  hint: {
    fontSize: 12,
    marginTop: 2,
  },
});
