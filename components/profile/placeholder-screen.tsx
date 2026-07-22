import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/ui/screen-header';
import { useThemeColor } from '@/hooks/use-theme-color';

type PlaceholderScreenProps = {
  title: string;
  message?: string;
};

// Entry point for a settings section we haven't built yet — keeps the nav
// target real so ProfileScreen's rows have somewhere to go.
export function PlaceholderScreen({ title, message }: PlaceholderScreenProps) {
  const insets = useSafeAreaInsets();
  const background = useThemeColor({}, 'background');
  const muted = useThemeColor({}, 'muted');

  return (
    <View style={[styles.screen, { backgroundColor: background, paddingTop: insets.top }]}>
      <ScreenHeader title={title} />
      <View style={styles.body}>
        <Text style={[styles.message, { color: muted }]}>{message ?? `${title} settings are coming soon.`}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  message: {
    fontSize: 15,
    textAlign: 'center',
  },
});
