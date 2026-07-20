import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { InviteAcceptList } from '@/components/patient/invite-accept-list';
import { ScreenHeader } from '@/components/ui/screen-header';
import { useMyInvites } from '@/hooks/use-my-invites';
import { useThemeColor } from '@/hooks/use-theme-color';
import { usePatientContext } from '@/lib/patient-context';

// Reachable from the Profile tab's "Pending Invites" row — the "alongside"
// half of Part A #4: a user who already has an active patient (so never
// sees the pre-tabs InviteAcceptGate) still needs somewhere to accept an
// invite to a second care team that arrives later.
export function InvitesScreen() {
  const insets = useSafeAreaInsets();
  const background = useThemeColor({}, 'background');
  const muted = useThemeColor({}, 'muted');
  const { user } = usePatientContext();
  const { invites, loading, accept, decline } = useMyInvites(user.id);

  return (
    <View style={[styles.screen, { backgroundColor: background, paddingTop: insets.top }]}>
      <ScreenHeader title="Invites" />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}>
        {loading ? (
          <ActivityIndicator />
        ) : invites.length === 0 ? (
          <Text style={[styles.empty, { color: muted }]}>No pending invites.</Text>
        ) : (
          <InviteAcceptList invites={invites} onAccept={accept} onDecline={decline} />
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 4,
  },
  empty: {
    fontSize: 15,
    textAlign: 'center',
    paddingVertical: 24,
  },
});
