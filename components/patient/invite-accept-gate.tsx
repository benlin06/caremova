import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { InviteAcceptList } from '@/components/patient/invite-accept-list';
import type { MyPendingInvite } from '@/hooks/use-my-invites';
import { useThemeColor } from '@/hooks/use-theme-color';
import { supabase } from '@/lib/supabase';
import { useResponsiveLayout } from '@/lib/responsive';

type InviteAcceptGateProps = {
  invites: MyPendingInvite[];
  onAccept: (id: string) => Promise<{ error: string | null }>;
  onDecline: (id: string) => Promise<{ error: string | null }>;
};

// Shown by PatientProvider (lib/patient-context.tsx) in place of
// CreatePatientScreen when the signed-in user has no active patient yet
// but does have one or more pending invites — accepting one is how most
// caretaker/family members are expected to join a team, vs. CreatePatientScreen
// which is for the primary_caretaker starting a brand-new patient record.
export function InviteAcceptGate({ invites, onAccept, onDecline }: InviteAcceptGateProps) {
  const background = useThemeColor({}, 'background');
  const { contentWidthStyle } = useResponsiveLayout();
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');

  return (
    <View style={[styles.screen, { backgroundColor: background }]}>
      <ScrollView contentContainerStyle={[styles.content, contentWidthStyle]}>
        <Text style={[styles.title, { color: text }]}>You&apos;re invited</Text>
        <Text style={[styles.subtitle, { color: muted }]}>
          {invites.length === 1
            ? 'Someone added you to their care team. Accept to join.'
            : `You've been added to ${invites.length} care teams. Accept the ones you'd like to join.`}
        </Text>

        <InviteAcceptList invites={invites} onAccept={onAccept} onDecline={onDecline} />

        {/* Same dead-end as CreatePatientScreen's Sign Out link: no tab bar
            exists yet to reach Profile's sign-out button from, so a user
            who wants to abandon the session without accepting/declining
            anything needs an escape hatch here too. */}
        <Pressable
          onPress={() => supabase.auth.signOut()}
          hitSlop={8}
          style={({ pressed }) => [styles.signOut, pressed && styles.dim]}>
          <Text style={[styles.signOutText, { color: muted }]}>Sign Out</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    padding: 24,
    gap: 16,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 21,
    marginBottom: 8,
  },
  signOut: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  dim: {
    opacity: 0.6,
  },
  signOutText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
