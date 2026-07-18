import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { useThemeColor } from '@/hooks/use-theme-color';

type ScreenHeaderProps = {
  title: string;
};

// Shared back-button + title header for screens pushed outside the tab bar
// (Logs, Profile settings placeholders) — this app draws every screen title
// itself rather than using native navigation headers, so these need one too.
export function ScreenHeader({ title }: ScreenHeaderProps) {
  const router = useRouter();
  const text = useThemeColor({}, 'text');
  const accent = useThemeColor({}, 'accent');

  return (
    <View style={styles.header}>
      <Pressable onPress={() => router.back()} hitSlop={8} style={styles.side}>
        <IconSymbol name="chevron.left" size={22} color={accent} />
      </Pressable>
      <Text style={[styles.title, { color: text }]} numberOfLines={1}>
        {title}
      </Text>
      <View style={styles.side} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingBottom: 8,
    gap: 8,
  },
  side: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    flexShrink: 1,
  },
});
