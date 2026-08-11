import { useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { InviteAcceptList } from '@/components/patient/invite-accept-list';
import { ScreenHeader } from '@/components/ui/screen-header';
import { useMyInvites } from '@/hooks/use-my-invites';
import { useThemeColor } from '@/hooks/use-theme-color';
import { usePatientContext } from '@/lib/patient-context';
import { useResponsiveLayout } from '@/lib/responsive';

// Reachable from the Profile tab's "Pending Invites" row — the "alongside"
// half of Part A #4: a user who already has an active patient (so never
// sees the pre-tabs InviteAcceptGate) still needs somewhere to accept an
// invite to a second care team that arrives later.
export function InvitesScreen() {
  const insets = useSafeAreaInsets();
  const { contentWidthStyle } = useResponsiveLayout();
  const background = useThemeColor({}, 'background');
  const muted = useThemeColor({}, 'muted');
  const { user, refetchPatients } = usePatientContext();
  const { invites, loading, refetch, accept, decline } = useMyInvites(user.id);

  // Mirrors the fix on the Profile tab's own useMyInvites instance: without
  // this, an invite that arrived while this screen sat mounted in the
  // background wouldn't show until a full app reload.
  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch])
  );

  // Accepting here joins a new care team, so useMyPatients' list (read from
  // PatientProvider) needs the same refetch-after-mutation treatment
  // lib/patient-context.tsx already gives the pre-tabs InviteAcceptGate —
  // otherwise the newly-joined patient wouldn't show up anywhere until
  // logout/login.
  const handleAccept = useCallback(
    async (id: string) => {
      const result = await accept(id);
      if (!result.error) await refetchPatients();
      return result;
    },
    [accept, refetchPatients]
  );

  return (
    <View style={[styles.screen, { backgroundColor: background, paddingTop: insets.top }]}>
      <ScreenHeader title="Invites" />
      <ScrollView contentContainerStyle={[styles.content, contentWidthStyle, { paddingBottom: insets.bottom + 32 }]}>
        {loading ? (
          <ActivityIndicator />
        ) : invites.length === 0 ? (
          <Text style={[styles.empty, { color: muted }]}>No pending invites.</Text>
        ) : (
          <InviteAcceptList invites={invites} onAccept={handleAccept} onDecline={decline} />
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
