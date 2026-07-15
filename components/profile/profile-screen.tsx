import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useThemeColor } from '@/hooks/use-theme-color';
import { usePatientContext } from '@/lib/patient-context';
import { supabase } from '@/lib/supabase';

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

export function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const background = useThemeColor({}, 'background');
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const accent = useThemeColor({}, 'accent');
  const accentSoft = useThemeColor({}, 'accentSoft');

  const { user } = usePatientContext();

  return (
    <View style={[styles.screen, { backgroundColor: background, paddingTop: insets.top }]}>
      <Text style={[styles.title, { color: text }]}>Profile</Text>

      <View style={styles.identity}>
        <View style={[styles.avatar, { backgroundColor: accentSoft }]}>
          <Text style={[styles.initials, { color: accent }]}>{initials(user.name)}</Text>
        </View>
        <Text style={[styles.name, { color: text }]}>{user.name}</Text>
        <Text style={[styles.email, { color: muted }]}>{user.email}</Text>
      </View>

      <Pressable
        onPress={() => supabase.auth.signOut()}
        style={({ pressed }) => [styles.signOutButton, { borderColor: accent }, pressed && styles.dim]}>
        <Text style={[styles.signOutText, { color: accent }]}>Sign Out</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: 20,
    gap: 32,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    paddingTop: 12,
  },
  identity: {
    alignItems: 'center',
    gap: 4,
    paddingTop: 12,
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  initials: {
    fontSize: 24,
    fontWeight: '700',
  },
  name: {
    fontSize: 20,
    fontWeight: '700',
  },
  email: {
    fontSize: 15,
  },
  signOutButton: {
    borderWidth: 2,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  dim: {
    opacity: 0.7,
  },
  signOutText: {
    fontSize: 16,
    fontWeight: '700',
  },
});
