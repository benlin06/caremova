import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import type { MyPendingInvite } from '@/hooks/use-my-invites';
import { useThemeColor } from '@/hooks/use-theme-color';
import { ROLE_LABEL } from '@/lib/roles';

type InviteAcceptListProps = {
  invites: MyPendingInvite[];
  onAccept: (id: string) => Promise<{ error: string | null }>;
  onDecline: (id: string) => Promise<{ error: string | null }>;
};

// One row per pending invite: patient name, role, who invited them, and
// Accept/Decline actions. Shared by the pre-tabs gate (brand-new users with
// no patient yet) and the Profile tab's "Pending Invites" screen (existing
// users who pick up a new invite later) — see lib/patient-context.tsx and
// app/(tabs)/invites.tsx.
export function InviteAcceptList({ invites, onAccept, onDecline }: InviteAcceptListProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorById, setErrorById] = useState<Record<string, string>>({});

  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const surface = useThemeColor({}, 'surface');
  const accent = useThemeColor({}, 'accent');
  const danger = useThemeColor({}, 'danger');

  const handle = async (id: string, action: (id: string) => Promise<{ error: string | null }>) => {
    setBusyId(id);
    setErrorById((prev) => ({ ...prev, [id]: '' }));
    const { error } = await action(id);
    setBusyId(null);
    if (error) setErrorById((prev) => ({ ...prev, [id]: error }));
  };

  return (
    <View style={styles.list}>
      {invites.map((invite) => {
        const busy = busyId === invite.id;
        return (
          <View key={invite.id} style={[styles.card, { backgroundColor: surface, borderColor: border }]}>
            <Text style={[styles.patientName, { color: text }]}>{invite.patientName}</Text>
            <Text style={[styles.meta, { color: muted }]}>
              As {ROLE_LABEL[invite.role]} · Invited by {invite.inviterName}
            </Text>

            {errorById[invite.id] ? (
              <Text style={[styles.error, { color: danger }]}>{errorById[invite.id]}</Text>
            ) : null}

            <View style={styles.actions}>
              <Pressable
                onPress={() => handle(invite.id, onDecline)}
                disabled={busy}
                style={({ pressed }) => [styles.declineButton, { borderColor: border }, (pressed || busy) && styles.dim]}>
                <Text style={[styles.declineText, { color: muted }]}>Decline</Text>
              </Pressable>
              <Pressable
                onPress={() => handle(invite.id, onAccept)}
                disabled={busy}
                style={({ pressed }) => [styles.acceptButton, { backgroundColor: accent }, (pressed || busy) && styles.dim]}>
                {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.acceptText}>Accept</Text>}
              </Pressable>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: 12,
  },
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
    padding: 16,
    gap: 4,
  },
  patientName: {
    fontSize: 17,
    fontWeight: '700',
  },
  meta: {
    fontSize: 14,
  },
  error: {
    fontSize: 13,
    marginTop: 4,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
  },
  declineButton: {
    flex: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  declineText: {
    fontSize: 15,
    fontWeight: '600',
  },
  acceptButton: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  acceptText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
  },
  dim: {
    opacity: 0.6,
  },
});
