import { Pressable, StyleSheet, Text, View } from 'react-native';

import { IconSymbol, type IconSymbolName } from '@/components/ui/icon-symbol';
import { Colors } from '@/constants/theme';
import type { ActivityLogEntry } from '@/hooks/use-activity-log';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useThemeColor } from '@/hooks/use-theme-color';
import { formatAbsolute, formatRelativeShort } from '@/lib/format-time';
import { getSeverityColor } from '@/lib/severity';

const KIND_ICON: Record<ActivityLogEntry['kind'], IconSymbolName> = {
  medication: 'pills.fill',
  intake: 'drop.fill',
  lkw: 'checkmark.circle.fill',
  statusCheck: 'heart.fill',
  sleep: 'moon.fill',
  activity: 'figure.walk',
  flag: 'flag.fill',
};

export function LogEntryRow({ entry, onPress }: { entry: ActivityLogEntry; onPress?: () => void }) {
  const scheme = useColorScheme() ?? 'light';
  const colors = Colors[scheme];
  const surface = useThemeColor({}, 'surface');
  const border = useThemeColor({}, 'border');
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const accent = useThemeColor({}, 'accent');
  const accentSoft = useThemeColor({}, 'accentSoft');

  // A Concerning/Urgent check-in's entry carries `severity` too (merged with
  // the flag it raised — see useActivityLog), so it gets the same
  // severity-tinted flag icon as a standalone flag instead of duplicating a
  // separate "Flag raised" row right under it.
  const raisedFlag = entry.kind === 'statusCheck' && !!entry.severity;
  const tint = (entry.kind === 'flag' || raisedFlag) && entry.severity ? getSeverityColor(colors, entry.severity) : accent;
  const icon = raisedFlag ? 'flag.fill' : KIND_ICON[entry.kind];

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: surface, borderColor: border },
        pressed && onPress && styles.pressed,
      ]}>
      <View style={[styles.iconWrap, { backgroundColor: accentSoft }]}>
        <IconSymbol name={icon} size={18} color={tint} />
      </View>
      <View style={styles.rowBody}>
        <Text style={[styles.rowTitle, { color: text }]}>{entry.title}</Text>
        {entry.subtitle && (
          <Text style={[styles.rowSubtitle, { color: muted }]} numberOfLines={2}>
            {entry.subtitle}
          </Text>
        )}
        <Text style={[styles.rowMeta, { color: muted }]}>
          {entry.actorName} · {formatRelativeShort(entry.timestamp)} · {formatAbsolute(entry.timestamp)}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    padding: 12,
  },
  pressed: {
    opacity: 0.6,
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBody: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  rowSubtitle: {
    fontSize: 14,
    lineHeight: 19,
  },
  rowMeta: {
    fontSize: 12,
    marginTop: 2,
  },
});
