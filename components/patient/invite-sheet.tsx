import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import { PillSelect } from '@/components/ui/pill-select';
import type { MembershipRole } from '@/hooks/use-care-team';
import { useThemeColor } from '@/hooks/use-theme-color';
import { ROLE_LABEL } from '@/lib/roles';

type InviteSheetProps = {
  visible: boolean;
  allowedRoles: MembershipRole[];
  onClose: () => void;
  onInvite: (email: string, role: MembershipRole) => Promise<{ error: string | null; needsSignup?: boolean }>;
};

export function InviteSheet({ visible, allowedRoles, onClose, onInvite }: InviteSheetProps) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<MembershipRole | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [needsSignup, setNeedsSignup] = useState(false);

  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const surface = useThemeColor({}, 'surface');
  const accent = useThemeColor({}, 'accent');
  const danger = useThemeColor({}, 'danger');
  const warning = useThemeColor({}, 'warning');
  const warningSoft = useThemeColor({}, 'warningSoft');

  useEffect(() => {
    if (visible) {
      setEmail('');
      setRole(allowedRoles.length === 1 ? allowedRoles[0] : null);
      setErrorMessage(null);
      setNeedsSignup(false);
    }
  }, [visible, allowedRoles]);

  const roleOptions = allowedRoles.map((value) => ({ value, label: ROLE_LABEL[value] }));

  const handleInvite = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !role) return;
    setSubmitting(true);
    setErrorMessage(null);
    setNeedsSignup(false);
    const { error, needsSignup: signupNeeded } = await onInvite(trimmedEmail, role);
    setSubmitting(false);
    if (signupNeeded) {
      setNeedsSignup(true);
      return;
    }
    if (error) {
      setErrorMessage(error);
      return;
    }
    onClose();
  };

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={styles.content}>
        <Text style={[styles.title, { color: text }]}>Invite Someone</Text>
        <Text style={[styles.subtitle, { color: muted }]}>
          They&apos;ll need to accept the invite the next time they sign in.
        </Text>

        <View style={styles.section}>
          <Text style={[styles.label, { color: muted }]}>Email</Text>
          <TextInput
            style={[styles.input, { color: text, borderColor: border, backgroundColor: surface }]}
            placeholder="name@example.com"
            placeholderTextColor={muted}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
            editable={!submitting}
          />
        </View>

        <View style={styles.section}>
          <Text style={[styles.label, { color: muted }]}>Role</Text>
          <PillSelect options={roleOptions} value={role} onChange={setRole} disabled={submitting} />
        </View>

        {needsSignup && (
          <View style={[styles.notice, { backgroundColor: warningSoft }]}>
            <Text style={[styles.noticeText, { color: warning }]}>
              This person doesn&apos;t have a CareThread account yet. Ask them to sign up, then try inviting them
              again.
            </Text>
          </View>
        )}
        {errorMessage && <Text style={[styles.error, { color: danger }]}>{errorMessage}</Text>}

        <Pressable
          onPress={handleInvite}
          disabled={submitting || !email.trim() || !role}
          style={({ pressed }) => [
            styles.confirmButton,
            { backgroundColor: accent },
            (pressed || submitting || !email.trim() || !role) && styles.dim,
          ]}>
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.confirmText}>Send Invite</Text>
          )}
        </Pressable>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: 8,
    gap: 16,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 19,
    marginTop: -8,
  },
  section: {
    gap: 8,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 14,
    fontSize: 15,
  },
  notice: {
    borderRadius: 12,
    padding: 12,
  },
  noticeText: {
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '600',
  },
  error: {
    fontSize: 14,
  },
  confirmButton: {
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
  },
  dim: {
    opacity: 0.6,
  },
  confirmText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
});
