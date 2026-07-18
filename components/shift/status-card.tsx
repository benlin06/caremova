import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useThemeColor } from '@/hooks/use-theme-color';
import type { LastStatus } from '@/hooks/use-shift-screen';
import { formatAbsolute, formatRelativePrecise } from '@/lib/format-time';
import { getStatusColor } from '@/lib/status';

type StatusCardProps = {
  lastStatus: LastStatus | null;
};

export function StatusCard({ lastStatus }: StatusCardProps) {
  const [showAbsolute, setShowAbsolute] = useState(false);
  const [, forceTick] = useState(0);
  const scheme = useColorScheme() ?? 'light';
  const colors = Colors[scheme];
  const surface = useThemeColor({}, 'surface');
  const accent = useThemeColor({}, 'accent');
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');

  // Keep the relative time ("2h 14m ago") live without a full data refetch.
  useEffect(() => {
    const id = setInterval(() => forceTick((n) => n + 1), 60000);
    return () => clearInterval(id);
  }, []);

  const statusColor = lastStatus ? getStatusColor(colors, lastStatus.status) : accent;

  return (
    <Pressable
      onPress={() => setShowAbsolute((s) => !s)}
      style={[styles.card, { backgroundColor: surface, borderColor: statusColor }]}>
      <Text style={[styles.label, { color: muted }]}>Last Status</Text>
      {lastStatus ? (
        <>
          <Text style={[styles.value, { color: statusColor }]}>{lastStatus.status}</Text>
          <Text style={[styles.time, { color: text }]}>
            {showAbsolute
              ? formatAbsolute(lastStatus.timestamp)
              : formatRelativePrecise(lastStatus.timestamp)}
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
  time: {
    fontSize: 15,
    fontWeight: '600',
  },
  hint: {
    fontSize: 12,
    marginTop: 2,
  },
});
