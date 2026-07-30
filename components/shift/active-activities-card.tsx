import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { IconSymbol } from '@/components/ui/icon-symbol';
import type { ActivitySession } from '@/hooks/use-shift-screen';
import { useThemeColor } from '@/hooks/use-theme-color';
import { formatClock, formatDuration } from '@/lib/format-time';

type ActiveActivitiesCardProps = {
  activities: ActivitySession[];
  // Ending an activity is a write to intake_log, same as logging one, so
  // it's offered only to whoever is on shift. Everyone else still sees the
  // card — knowing an outing is in progress matters regardless of who can
  // close it out.
  canEnd: boolean;
  onEnd: (activity: ActivitySession) => void;
};

// Renders alongside the open flags and last status, above the shift
// controls: an activity that was started and never ended is exactly the
// kind of thing that gets forgotten between caretakers, so it stays on
// screen (with a live elapsed timer, like the on-shift timer) until someone
// closes it out.
export function ActiveActivitiesCard({ activities, canEnd, onEnd }: ActiveActivitiesCardProps) {
  const [, forceTick] = useState(0);
  const surface = useThemeColor({}, 'surface');
  const border = useThemeColor({}, 'border');
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const accent = useThemeColor({}, 'accent');

  // Keeps "42m" honest without refetching, the same way StatusCard keeps
  // its relative time live.
  useEffect(() => {
    if (activities.length === 0) return;
    const id = setInterval(() => forceTick((n) => n + 1), 60000);
    return () => clearInterval(id);
  }, [activities.length]);

  if (activities.length === 0) return null;

  return (
    <View style={styles.list}>
      {activities.map((activity) => (
        <View
          key={activity.id}
          style={[styles.row, { backgroundColor: surface, borderColor: accent }]}>
          <View style={[styles.iconWrap, { borderColor: border }]}>
            <IconSymbol name="figure.walk" size={18} color={accent} />
          </View>
          <View style={styles.body}>
            <Text style={[styles.name, { color: text }]} numberOfLines={1}>
              {activity.name}
            </Text>
            <Text style={[styles.meta, { color: muted }]}>
              In progress · started {formatClock(activity.startedAt)} ·{' '}
              {formatDuration(activity.startedAt)}
            </Text>
          </View>
          {canEnd && (
            <Pressable
              onPress={() => onEnd(activity)}
              hitSlop={8}
              style={({ pressed }) => [styles.endButton, { borderColor: accent }, pressed && styles.dim]}>
              <Text style={[styles.endButtonText, { color: accent }]}>End</Text>
            </Pressable>
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  iconWrap: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    gap: 2,
  },
  name: {
    fontSize: 15,
    fontWeight: '600',
  },
  meta: {
    fontSize: 12,
  },
  endButton: {
    borderWidth: 1.5,
    borderRadius: 10,
    paddingVertical: 7,
    paddingHorizontal: 14,
  },
  endButtonText: {
    fontSize: 14,
    fontWeight: '700',
  },
  dim: {
    opacity: 0.6,
  },
});
