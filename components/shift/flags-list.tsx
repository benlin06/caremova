import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useThemeColor } from '@/hooks/use-theme-color';
import type { IssueFlag, Severity } from '@/hooks/use-shift-screen';
import { getSeverityColor, SEVERITY_LABEL } from '@/lib/severity';

type FlagsListProps = {
  flags: IssueFlag[];
};

function useSeverityColor(severity: Severity) {
  const scheme = useColorScheme() ?? 'light';
  return getSeverityColor(Colors[scheme], severity);
}

function FlagRow({ flag }: { flag: IssueFlag }) {
  const [expanded, setExpanded] = useState(false);
  const surface = useThemeColor({}, 'surface');
  const border = useThemeColor({}, 'border');
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const dotColor = useSeverityColor(flag.severity);

  return (
    <Pressable
      onPress={() => setExpanded((e) => !e)}
      style={[styles.row, { backgroundColor: surface, borderColor: border }]}>
      <View style={styles.rowHeader}>
        <View style={[styles.dot, { backgroundColor: dotColor }]} />
        <Text
          style={[styles.description, { color: text }]}
          numberOfLines={expanded ? undefined : 1}>
          {flag.description}
        </Text>
      </View>
      {expanded && (
        <View style={styles.detail}>
          <Text style={[styles.tag, { color: dotColor }]}>
            {SEVERITY_LABEL[flag.severity]} severity
          </Text>
          <Text style={[styles.raisedBy, { color: muted }]}>Raised by {flag.raised_by_name}</Text>
        </View>
      )}
    </Pressable>
  );
}

const COLLAPSED_COUNT = 3;

export function FlagsList({ flags }: FlagsListProps) {
  const [expanded, setExpanded] = useState(false);
  const muted = useThemeColor({}, 'muted');
  const accent = useThemeColor({}, 'accent');

  if (flags.length === 0) return null;

  const visibleFlags = expanded ? flags : flags.slice(0, COLLAPSED_COUNT);
  const hiddenCount = flags.length - visibleFlags.length;

  return (
    <View style={styles.list}>
      {visibleFlags.map((flag) => (
        <FlagRow key={flag.id} flag={flag} />
      ))}
      {hiddenCount > 0 && (
        <Pressable onPress={() => setExpanded(true)} hitSlop={8} style={styles.seeAll}>
          <Text style={[styles.seeAllText, { color: accent }]}>See all ({flags.length})</Text>
        </Pressable>
      )}
      {expanded && flags.length > COLLAPSED_COUNT && (
        <Pressable onPress={() => setExpanded(false)} hitSlop={8} style={styles.seeAll}>
          <Text style={[styles.seeAllText, { color: muted }]}>Show fewer</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: 8,
  },
  seeAll: {
    alignSelf: 'flex-start',
    paddingVertical: 4,
  },
  seeAllText: {
    fontSize: 14,
    fontWeight: '600',
  },
  row: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  description: {
    fontSize: 15,
    fontWeight: '500',
    flexShrink: 1,
  },
  detail: {
    marginTop: 8,
    marginLeft: 18,
    gap: 2,
  },
  tag: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  raisedBy: {
    fontSize: 13,
  },
});
