import { useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { IconSymbol } from '@/components/ui/icon-symbol';

import { useThemeColor } from '@/hooks/use-theme-color';
import type { MedicationToday, MedicationTodayStatus } from '@/hooks/use-todays-medications';
import { formatClock } from '@/lib/format-time';

const STATUS_LABEL: Record<MedicationTodayStatus, string> = {
  given: 'Given',
  missed: 'Missed',
  refused: 'Refused',
  pending: 'Pending',
};

function useStatusColor(status: MedicationTodayStatus) {
  const accent = useThemeColor({}, 'accent');
  const danger = useThemeColor({}, 'danger');
  const warning = useThemeColor({}, 'warning');
  const muted = useThemeColor({}, 'muted');
  if (status === 'given') return accent;
  if (status === 'missed') return danger;
  if (status === 'refused') return warning;
  return muted;
}

function MedicationRow({
  item,
  showDivider,
  onPress,
}: {
  item: MedicationToday;
  showDivider: boolean;
  // Undefined for anyone who can't log right now (no shift, and not a role
  // that logs directly) — the list then reads exactly as it always did,
  // rather than offering a tap that would be refused.
  onPress?: () => void;
}) {
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const color = useStatusColor(item.status);

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={onPress ? `Log ${item.name}` : undefined}
      style={({ pressed }) => [
        styles.row,
        showDivider && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: border },
        pressed && onPress && styles.dim,
      ]}>
      <View style={styles.rowLeft}>
        <Text style={[styles.name, { color: text }]} numberOfLines={1}>
          {item.name}
        </Text>
        {item.dosage && (
          <Text style={[styles.dosage, { color: muted }]} numberOfLines={1}>
            {item.dosage}
          </Text>
        )}
      </View>
      <View style={styles.rowRight}>
        {item.loggedAt && <Text style={[styles.time, { color: muted }]}>{formatClock(item.loggedAt)}</Text>}
        <View style={styles.statusTag}>
          <View style={[styles.dot, { backgroundColor: color }]} />
          <Text style={[styles.statusLabel, { color }]}>{STATUS_LABEL[item.status]}</Text>
        </View>
      </View>
      {onPress && <IconSymbol name="chevron.right" size={16} color={muted} />}
    </Pressable>
  );
}

type TodaysMedicationsCardProps = {
  items: MedicationToday[];
  loading: boolean;
  refetch: () => void;
  // Opens Log Medication on that one medication. Omitted when logging isn't
  // available to this person right now, which is what makes the rows inert.
  onQuickLog?: (medication: MedicationToday) => void;
};

export function TodaysMedicationsCard({
  items,
  loading,
  refetch,
  onQuickLog,
}: TodaysMedicationsCardProps) {
  const surface = useThemeColor({}, 'surface');
  const border = useThemeColor({}, 'border');
  const muted = useThemeColor({}, 'muted');

  // The Shift tab stays mounted when navigating away (React Navigation
  // doesn't unmount inactive tabs), so without this a medication added on
  // the Patient tab would never appear here until a full app reload.
  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch])
  );

  // Only medications actually due today per their schedule; off-schedule
  // logs (e.g. a weekly med given early) still surface once logged.
  const dueItems = items.filter((item) => item.dueToday || item.status !== 'pending');

  if (!loading && dueItems.length === 0) return null;

  return (
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, { color: muted }]}>Today&apos;s Medications</Text>
      <View style={[styles.card, { backgroundColor: surface, borderColor: border }]}>
        {loading ? (
          <ActivityIndicator style={styles.loading} />
        ) : (
          dueItems.map((item, i) => (
            <MedicationRow
              key={item.id}
              item={item}
              showDivider={i > 0}
              onPress={onQuickLog ? () => onQuickLog(item) : undefined}
            />
          ))
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 8,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    paddingHorizontal: 4,
  },
  loading: {
    paddingVertical: 16,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  rowLeft: {
    flexShrink: 1,
    gap: 1,
  },
  name: {
    fontSize: 15,
    fontWeight: '600',
  },
  dosage: {
    fontSize: 13,
  },
  rowRight: {
    alignItems: 'flex-end',
    gap: 2,
  },
  time: {
    fontSize: 12,
  },
  statusTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  statusLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  dim: {
    opacity: 0.6,
  },
});
