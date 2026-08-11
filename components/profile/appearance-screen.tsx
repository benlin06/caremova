import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { ScreenHeader } from '@/components/ui/screen-header';
import { useThemeColor } from '@/hooks/use-theme-color';
import { type ThemePreference, useThemePreference } from '@/lib/theme-preference-context';
import { useResponsiveLayout } from '@/lib/responsive';

const OPTIONS: { value: ThemePreference; label: string; description: string }[] = [
  { value: 'light', label: 'Light', description: 'Always use the light theme.' },
  { value: 'dark', label: 'Dark', description: 'Always use the dark theme.' },
  { value: 'system', label: 'System', description: "Match this device's setting." },
];

export function AppearanceScreen() {
  const insets = useSafeAreaInsets();
  const { contentWidthStyle } = useResponsiveLayout();
  const background = useThemeColor({}, 'background');
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const accent = useThemeColor({}, 'accent');
  const surface = useThemeColor({}, 'surface');
  const border = useThemeColor({}, 'border');

  const { preference, setPreference } = useThemePreference();

  return (
    <View style={[styles.screen, { backgroundColor: background, paddingTop: insets.top }]}>
      <ScreenHeader title="Appearance" />
      <View style={[styles.content, contentWidthStyle]}>
        <View style={[styles.card, { backgroundColor: surface, borderColor: border }]}>
          {OPTIONS.map((option, i) => {
            const selected = option.value === preference;
            return (
              <Pressable
                key={option.value}
                onPress={() => setPreference(option.value)}
                style={({ pressed }) => [
                  styles.row,
                  i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: border },
                  pressed && styles.dim,
                ]}>
                <View style={styles.rowLeft}>
                  <Text style={[styles.rowLabel, { color: text }]}>{option.label}</Text>
                  <Text style={[styles.rowDescription, { color: muted }]}>{option.description}</Text>
                </View>
                {selected && <IconSymbol name="checkmark.circle.fill" size={22} color={accent} />}
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    paddingHorizontal: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 12,
    gap: 12,
  },
  rowLeft: {
    flexShrink: 1,
    gap: 2,
  },
  rowLabel: {
    fontSize: 16,
    fontWeight: '600',
  },
  rowDescription: {
    fontSize: 13,
  },
  dim: {
    opacity: 0.7,
  },
});
