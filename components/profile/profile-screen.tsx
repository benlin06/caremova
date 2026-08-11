import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CreatePatientSheet } from '@/components/patient/create-patient-sheet';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { IconSymbol, type IconSymbolName } from '@/components/ui/icon-symbol';
import type { Patient } from '@/hooks/use-patient';
import { useMyActiveShift } from '@/hooks/use-my-active-shift';
import { useMyInvites } from '@/hooks/use-my-invites';
import { useThemeColor } from '@/hooks/use-theme-color';
import { usePatientContext } from '@/lib/patient-context';
import { useResponsiveLayout } from '@/lib/responsive';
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
  const { contentWidthStyle } = useResponsiveLayout();
  const router = useRouter();
  const background = useThemeColor({}, 'background');
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const accent = useThemeColor({}, 'accent');
  const accentSoft = useThemeColor({}, 'accentSoft');
  const surface = useThemeColor({}, 'surface');
  const border = useThemeColor({}, 'border');

  const { user, patient, patients, archivedPatients, switchPatient, refetchPatients } = usePatientContext();
  const { invites, refetch: refetchInvites } = useMyInvites(user.id);
  const { hasActiveShift, refetch: refetchActiveShift } = useMyActiveShift(patient.id, user.id);
  const [createPatientVisible, setCreatePatientVisible] = useState(false);
  const [switchTarget, setSwitchTarget] = useState<{ patientId: string; name: string } | null>(null);
  const [signOutConfirmVisible, setSignOutConfirmVisible] = useState(false);

  // The tab bar keeps every screen mounted (see the identical note in
  // patient-profile-screen.tsx), so without this, a fresh invite arriving
  // or an invite accepted/declined from the Invites screen would leave this
  // screen's own useMyInvites instance stale until a full app reload.
  // refetchActiveShift is included for the same reason: hasActiveShift only
  // fetches on mount/patientId change, so starting a shift from the Shift
  // tab and then tabbing over here (without patientId ever changing) would
  // otherwise leave hasActiveShift stuck at its stale "false" and silently
  // skip the switch warning below.
  useFocusEffect(
    useCallback(() => {
      refetchInvites();
      refetchActiveShift();
    }, [refetchInvites, refetchActiveShift])
  );

  return (
    <View style={[styles.screen, { backgroundColor: background, paddingTop: insets.top }]}>
      <ScrollView
        contentContainerStyle={[styles.content, contentWidthStyle, { paddingBottom: insets.bottom + 32 }]}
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

      {/* Shown even for a single patient (Part A #3) — this is also the only
          way to reach that one patient's profile via the checked-row tap
          (Part A #5), not just the entry point for adding a second one. */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: muted }]}>Patients</Text>
          <Pressable onPress={() => setCreatePatientVisible(true)} hitSlop={8}>
            <Text style={[styles.addLink, { color: accent }]}>+ Add</Text>
          </Pressable>
        </View>
        {patients.length > 0 && (
          <View style={[styles.card, { backgroundColor: surface, borderColor: border }]}>
            {patients.map((entry, i) => {
              const active = entry.patientId === patient.id;
              return (
                <Pressable
                  key={entry.patientId}
                  onPress={() => {
                    // Already-active row: nothing to switch to, so this
                    // navigates to that patient's profile instead of no-op
                    // (Part A #5).
                    if (active) {
                      router.push('/patient');
                      return;
                    }
                    // Switching out from under a running shift wouldn't end
                    // it — warn first rather than switch silently (Part A #4).
                    if (hasActiveShift) {
                      setSwitchTarget({ patientId: entry.patientId, name: entry.patient.name });
                      return;
                    }
                    switchPatient(entry.patientId);
                  }}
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

      {/* A tappable row into its own screen (components/profile/archived-patients-screen.tsx),
          matching the Appearance/Notifications/Account pattern below, rather
          than a list that grows directly on this page as more patients get
          archived. */}
      {archivedPatients.length > 0 && (
        <View style={styles.section}>
          <Pressable
            onPress={() => router.push('/settings-archived-patients')}
            style={({ pressed }) => [
              styles.card,
              styles.row,
              { backgroundColor: surface, borderColor: border },
              pressed && styles.dim,
            ]}>
            <View style={styles.rowLeft}>
              <IconSymbol name="person.fill" size={20} color={muted} />
              <Text style={[styles.rowLabel, { color: text }]}>
                Archived Patients ({archivedPatients.length})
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
        onPress={() => {
          // Signing out from under a running shift wouldn't end it — warn
          // first rather than sign out silently, same reasoning as the
          // mid-shift patient-switch warning above.
          if (hasActiveShift) {
            setSignOutConfirmVisible(true);
            return;
          }
          supabase.auth.signOut();
        }}
        style={({ pressed }) => [styles.signOutButton, { borderColor: accent }, pressed && styles.dim]}>
        <Text style={[styles.signOutText, { color: accent }]}>Sign Out</Text>
      </Pressable>
      </ScrollView>
      <CreatePatientSheet
        visible={createPatientVisible}
        onClose={() => setCreatePatientVisible(false)}
        onCreated={async (newPatient: Patient, { invite }) => {
          // refetchPatients() sets the shared patientLoading flag, which
          // makes PatientProvider (lib/patient-context.tsx) unmount this
          // whole tab tree behind a spinner until it resolves, then remount
          // at the initial route — same as handleLeaveConfirm above, which
          // is why that one has no success toast either: anything shown on
          // this screen right before/after the await won't survive it.
          // That remount is also why the handoff prompt's "Invite Someone"
          // navigates from here rather than from inside the sheet.
          setCreatePatientVisible(false);
          await refetchPatients();
          switchPatient(newPatient.id);
          if (invite) router.push({ pathname: '/patient', params: { invite: '1' } });
        }}
      />
      <ConfirmDialog
        visible={!!switchTarget}
        title="Switch patients?"
        message={
          switchTarget
            ? `Your shift for ${patient.name} keeps running in the background — switching just changes which patient you're viewing. Go to ${patient.name}'s Shift tab when you're ready to end it.`
            : ''
        }
        confirmLabel="Switch"
        cancelLabel="Cancel"
        onCancel={() => setSwitchTarget(null)}
        onConfirm={() => {
          if (!switchTarget) return;
          switchPatient(switchTarget.patientId);
          setSwitchTarget(null);
        }}
      />
      <ConfirmDialog
        visible={signOutConfirmVisible}
        title="Sign out with an active shift?"
        message={`Your shift for ${patient.name} keeps running in the background — signing out doesn't end it. End the shift from the Shift tab first if you don't want it left running.`}
        confirmLabel="Sign Out"
        cancelLabel="Cancel"
        destructive
        onCancel={() => setSignOutConfirmVisible(false)}
        onConfirm={() => {
          setSignOutConfirmVisible(false);
          supabase.auth.signOut();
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
