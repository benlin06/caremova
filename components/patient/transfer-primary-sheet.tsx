import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import { PillSelect } from '@/components/ui/pill-select';
import type { CareTeamMember, MembershipRole } from '@/hooks/use-care-team';
import { useThemeColor } from '@/hooks/use-theme-color';
import { ROLE_LABEL } from '@/lib/roles';

type TransferPrimarySheetProps = {
  visible: boolean;
  candidates: CareTeamMember[];
  onClose: () => void;
  onTransfer: (
    membershipId: string,
    outgoingRole: MembershipRole
  ) => Promise<{ error: string | null }>;
};

// Where the outgoing primary caretaker lands. Not 'primary_caretaker' —
// there's exactly one per patient and the person being promoted is about to
// be it. Ordered least to most surprising: staying on as a working caretaker
// is what used to happen automatically, so it stays the default, but the
// other two are the reason this picker exists.
const OUTGOING_ROLES: MembershipRole[] = ['caretaker', 'family', 'family_admin'];

const OUTGOING_ROLE_NOTE: Record<string, string> = {
  caretaker: 'You keep working shifts and logging care.',
  family: 'You can follow along and log care directly, without working shifts.',
  family_admin: 'You keep inviting family members, without working shifts.',
};

// A significant, hard-to-reverse action, so this always goes through a
// confirmation step before submitting. The confirm view renders inline
// within this same BottomSheet (toggled by `selected`) rather than as a
// second stacked <Modal> — see log-entry-detail-sheet.tsx's identical
// pattern and the reason documented there: two native Modals opening/
// closing together is a known source of the touch responder chain getting
// stuck on-device.
export function TransferPrimarySheet({
  visible,
  candidates,
  onClose,
  onTransfer,
}: TransferPrimarySheetProps) {
  const [selected, setSelected] = useState<CareTeamMember | null>(null);
  const [outgoingRole, setOutgoingRole] = useState<MembershipRole>('caretaker');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const accent = useThemeColor({}, 'accent');
  const danger = useThemeColor({}, 'danger');

  useEffect(() => {
    if (visible) {
      setSelected(null);
      setOutgoingRole('caretaker');
      setSubmitting(false);
      setErrorMessage(null);
    }
  }, [visible]);

  const handleConfirm = async () => {
    if (!selected) return;
    setSubmitting(true);
    setErrorMessage(null);
    const result = await onTransfer(selected.id, outgoingRole);
    setSubmitting(false);
    if (result.error) {
      setErrorMessage(result.error);
      return;
    }
    onClose();
  };

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      {selected ? (
        <View style={styles.content}>
          <Text style={[styles.title, { color: text }]}>Make {selected.name} primary caretaker?</Text>
          <Text style={[styles.subtitle, { color: muted }]}>
            {selected.name} will become the primary caretaker for this patient. The new primary
            caretaker can transfer the role again later.
          </Text>

          {/* Asked here rather than assumed, because the answer isn't
              guessable from the transfer itself: handing the role over
              because you're stepping back and handing it over because someone
              else should run the rota land in different places. This is the
              last moment you can set it — afterwards you no longer hold the
              role that can change roles. */}
          <View style={[styles.section, { borderTopColor: border }]}>
            <Text style={[styles.fieldLabel, { color: text }]}>Your role afterwards</Text>
            <PillSelect
              options={OUTGOING_ROLES.map((role) => ({ value: role, label: ROLE_LABEL[role] }))}
              value={outgoingRole}
              onChange={(role) => role && setOutgoingRole(role)}
              disabled={submitting}
            />
            <Text style={[styles.fieldNote, { color: muted }]}>
              {OUTGOING_ROLE_NOTE[outgoingRole]}
            </Text>
          </View>

          {errorMessage && <Text style={[styles.error, { color: danger }]}>{errorMessage}</Text>}
          <View style={[styles.section, { borderTopColor: border }]}>
            <Pressable
              onPress={handleConfirm}
              disabled={submitting}
              style={({ pressed }) => [
                styles.confirmButton,
                { backgroundColor: danger, borderColor: danger },
                (pressed || submitting) && styles.dim,
              ]}>
              {submitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={[styles.confirmButtonText, { color: '#fff' }]}>
                  Transfer Primary Caretaker
                </Text>
              )}
            </Pressable>
            <Pressable
              onPress={() => setSelected(null)}
              disabled={submitting}
              style={({ pressed }) => [styles.cancelButton, (pressed || submitting) && styles.dim]}>
              <Text style={[styles.cancelButtonText, { color: accent }]}>Back</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.content}>
          <Text style={[styles.title, { color: text }]}>Transfer Primary Caretaker</Text>
          <Text style={[styles.subtitle, { color: muted }]}>
            Choose who takes over as primary caretaker.
          </Text>
          <View style={[styles.list, { borderTopColor: border }]}>
            {candidates.map((member, i) => (
              <Pressable
                key={member.id}
                onPress={() => setSelected(member)}
                style={({ pressed }) => [
                  styles.row,
                  i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: border },
                  pressed && styles.dim,
                ]}>
                <Text style={[styles.rowTitle, { color: text }]}>{member.name}</Text>
                <Text style={[styles.rowMeta, { color: muted }]}>{ROLE_LABEL[member.role]}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: 8,
    gap: 4,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 20,
    marginTop: 2,
  },
  list: {
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: 16,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  rowMeta: {
    fontSize: 13,
  },
  section: {
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: 16,
    paddingTop: 16,
    gap: 10,
  },
  fieldLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  fieldNote: {
    fontSize: 13,
    lineHeight: 18,
  },
  error: {
    fontSize: 14,
  },
  confirmButton: {
    borderWidth: 2,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  confirmButtonText: {
    fontSize: 15,
    fontWeight: '700',
  },
  cancelButton: {
    alignItems: 'center',
    paddingVertical: 14,
  },
  cancelButtonText: {
    fontSize: 15,
    fontWeight: '600',
  },
  dim: {
    opacity: 0.6,
  },
});
