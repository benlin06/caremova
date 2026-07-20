import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconSymbol, type IconSymbolName } from '@/components/ui/icon-symbol';
import { useMyInvites } from '@/hooks/use-my-invites';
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

const SETTINGS_ROWS: { label: string; icon: IconSymbolName; href: '/settings-appearance' | '/settings-notifications' | '/settings-account' }[] = [
  { label: 'Appearance', icon: 'paintbrush.fill', href: '/settings-appearance' },
  { label: 'Notifications', icon: 'bell.fill', href: '/settings-notifications' },
  { label: 'Account', icon: 'person.crop.circle.fill', href: '/settings-account' },
];

export function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const background = useThemeColor({}, 'background');
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const accent = useThemeColor({}, 'accent');
  const accentSoft = useThemeColor({}, 'accentSoft');
  const surface = useThemeColor({}, 'surface');
  const border = useThemeColor({}, 'border');

  const { user } = usePatientContext();
  const { invites } = useMyInvites(user.id);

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

      {invites.length > 0 && (
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: muted }]}>Invites</Text>
          <Pressable
            onPress={() => router.push('/invites')}
            style={({ pressed }) => [
              styles.card,
              styles.row,
              { backgroundColor: surface, borderColor: border },
              pressed && styles.dim,
            ]}>
            <View style={styles.rowLeft}>
              <IconSymbol name="person.badge.plus" size={20} color={accent} />
              <Text style={[styles.rowLabel, { color: text }]}>
                Pending Invites ({invites.length})
              </Text>
            </View>
            <IconSymbol name="chevron.right" size={18} color={muted} />
          </Pressable>
        </View>
      )}

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: muted }]}>Settings</Text>
        <View style={[styles.card, { backgroundColor: surface, borderColor: border }]}>
          {SETTINGS_ROWS.map((row, i) => (
            <Pressable
              key={row.href}
              onPress={() => router.push(row.href)}
              style={({ pressed }) => [
                styles.row,
                i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: border },
                pressed && styles.dim,
              ]}>
              <View style={styles.rowLeft}>
                <IconSymbol name={row.icon} size={20} color={accent} />
                <Text style={[styles.rowLabel, { color: text }]}>{row.label}</Text>
              </View>
              <IconSymbol name="chevron.right" size={18} color={muted} />
            </Pressable>
          ))}
        </View>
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 12,
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rowLabel: {
    fontSize: 15,
    fontWeight: '600',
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
