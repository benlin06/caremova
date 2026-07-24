import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { useThemeColor } from '@/hooks/use-theme-color';

type CollapsibleContactRowProps = {
  name: string | null;
  phone: string | null;
  fallbackLabel: string;
  bordered?: boolean;
};

// Compact replacement for the old always-expanded row (name + phone both
// shown, full width, every time) used on both the patient profile and the
// read-only archived-patient view — a single line collapsed by default,
// tap to reveal the phone number underneath.
export function CollapsibleContactRow({ name, phone, fallbackLabel, bordered }: CollapsibleContactRowProps) {
  const [expanded, setExpanded] = useState(false);
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');

  const canExpand = !!phone;

  return (
    <Pressable
      onPress={() => canExpand && setExpanded((prev) => !prev)}
      disabled={!canExpand}
      style={[styles.row, bordered && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: border }]}>
      <View style={styles.rowTop}>
        <Text style={[styles.name, { color: text }]} numberOfLines={1}>
          {name || fallbackLabel}
        </Text>
        {canExpand && (
          <IconSymbol name={expanded ? 'chevron.up' : 'chevron.down'} size={16} color={muted} />
        )}
      </View>
      {expanded && phone && (
        <View style={styles.phoneRow}>
          <IconSymbol name="phone.fill" size={13} color={muted} />
          <Text style={[styles.phone, { color: muted }]}>{phone}</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  name: {
    fontSize: 15,
    fontWeight: '600',
    flexShrink: 1,
  },
  phoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
  },
  phone: {
    fontSize: 14,
  },
});
