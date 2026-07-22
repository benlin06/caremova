import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CreatePatientSheet } from '@/components/patient/create-patient-sheet';
import { IconSymbol, type IconSymbolName } from '@/components/ui/icon-symbol';
import type { Patient } from '@/hooks/use-patient';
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

  const { user, patient, patients, switchPatient, refetchPatients } = usePatientContext();
  const { invites, refetch: refetchInvites } = useMyInvites(user.id);
  const [createPatientVisible, setCreatePatientVisible] = useState(false);

  // The tab bar keeps every screen mounted (see the identical note in
  // patient-profile-screen.tsx), so without this, a fresh invite arriving
  // or an invite accepted/declined from the Invites screen would leave this
  // screen's own useMyInvites instance stale until a full app reload.
  useFocusEffect(
    useCallback(() => {
      refetchInvites();
    }, [refetchInvites])
  );

  return (
    <View style={[styles.screen, { backgroundColor: background, paddingTop: insets.top }]}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
        showsVerticalScrollIndicator={false}>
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

      {/* Almost everyone belongs to exactly one care team (see
          hooks/use-patient.ts's useMyPatients), so the switcher rows below
          only show once there's actually a choice — but "+ Add" must always
          be reachable, since it's the only entry point to create a second
          patient after onboarding. */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: muted }]}>Patients</Text>
          <Pressable onPress={() => setCreatePatientVisible(true)} hitSlop={8}>
            <Text style={[styles.addLink, { color: accent }]}>+ Add</Text>
          </Pressable>
        </View>
        {patients.length > 1 && (
          <View style={[styles.card, { backgroundColor: surface, borderColor: border }]}>
            {patients.map((entry, i) => {
              const active = entry.patientId === patient.id;
              return (
                <Pressable
                  key={entry.patientId}
                  onPress={() => switchPatient(entry.patientId)}
                  style={({ pressed }) => [
                    styles.row,
                    i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: border },
                    pressed && styles.dim,
                  ]}>
                  <View style={styles.rowLeft}>
                    <IconSymbol
                      name={active ? 'checkmark.circle.fill' : 'person.fill'}
                      size={20}
                      color={active ? accent : muted}
                    />
                    <Text style={[styles.rowLabel, { color: text }]}>{entry.patient.name}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>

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
      </ScrollView>
      <CreatePatientSheet
        visible={createPatientVisible}
        onClose={() => setCreatePatientVisible(false)}
        onCreated={async (newPatient: Patient) => {
          // refetchPatients() sets the shared patientLoading flag, which
          // makes PatientProvider (lib/patient-context.tsx) unmount this
          // whole tab tree behind a spinner until it resolves, then remount
          // at the initial route — same as handleLeaveConfirm above, which
          // is why that one has no success toast either: anything shown on
          // this screen right before/after the await won't survive it.
          setCreatePatientVisible(false);
          await refetchPatients();
          switchPatient(newPatient.id);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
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
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  addLink: {
    fontSize: 14,
    fontWeight: '600',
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
