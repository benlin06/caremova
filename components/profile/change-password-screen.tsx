import { useState } from 'react';
import { ActivityIndicator, Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PasswordInput } from '@/components/ui/password-input';
import { ScreenHeader } from '@/components/ui/screen-header';
import { Toast } from '@/components/ui/toast';
import { useThemeColor } from '@/hooks/use-theme-color';
import { useToast } from '@/hooks/use-toast';
import { usePatientContext } from '@/lib/patient-context';
import { useResponsiveLayout } from '@/lib/responsive';

// Split out of the old single-screen Account layout so this has room to
// breathe (see components/profile/account-screen.tsx) — reached via its
// "Change Password" row, same pattern as Appearance/Notifications. The
// "locked out, can't sign in" email-reset flow lives here too since it's
// the natural fallback right next to the direct in-app change.
export function ChangePasswordScreen() {
  const insets = useSafeAreaInsets();
  const { contentWidthStyle } = useResponsiveLayout();
  const background = useThemeColor({}, 'background');
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const surface = useThemeColor({}, 'surface');
  const accent = useThemeColor({}, 'accent');
  const danger = useThemeColor({}, 'danger');

  const { user, sendPasswordReset, changePassword } = usePatientContext();
  const { message, action, showToast } = useToast();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [sendingReset, setSendingReset] = useState(false);

  const passwordChangeDirty = currentPassword.length > 0 && newPassword.length > 0;

  const handleChangePassword = async () => {
    if (!passwordChangeDirty) return;
    if (newPassword.length < 6) {
      setPasswordError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordError("New passwords don't match.");
      return;
    }
    setChangingPassword(true);
    setPasswordError(null);
    const result = await changePassword(currentPassword, newPassword);
    setChangingPassword(false);
    if (result.error) {
      setPasswordError(result.error);
      return;
    }
    setCurrentPassword('');
    setNewPassword('');
    setConfirmNewPassword('');
    showToast('Password updated');
  };

  const handleSendReset = async () => {
    setSendingReset(true);
    const result = await sendPasswordReset();
    setSendingReset(false);
    if (result.error) {
      showToast(result.error);
      return;
    }
    showToast(`Reset link sent to ${user.email}`);
  };

  return (
    <View style={[styles.screen, { backgroundColor: background, paddingTop: insets.top }]}>
      <ScreenHeader title="Change Password" />
      <Pressable style={styles.fill} onPress={Keyboard.dismiss}>
        <View style={[styles.content, contentWidthStyle]}>
          <View style={styles.section}>
            <Text style={[styles.label, { color: muted }]}>Current Password</Text>
            <PasswordInput
              style={[styles.input, { color: text, borderColor: border, backgroundColor: surface }]}
              iconColor={muted}
              value={currentPassword}
              onChangeText={setCurrentPassword}
              placeholder="Current password"
              placeholderTextColor={muted}
              autoComplete="current-password"
              editable={!changingPassword}
            />
          </View>

          <View style={styles.section}>
            <Text style={[styles.label, { color: muted }]}>New Password</Text>
            <PasswordInput
              style={[styles.input, { color: text, borderColor: border, backgroundColor: surface }]}
              iconColor={muted}
              value={newPassword}
              onChangeText={setNewPassword}
              placeholder="New password"
              placeholderTextColor={muted}
              autoComplete="new-password"
              editable={!changingPassword}
            />
            <PasswordInput
              style={[styles.input, { color: text, borderColor: border, backgroundColor: surface }]}
              iconColor={muted}
              value={confirmNewPassword}
              onChangeText={setConfirmNewPassword}
              placeholder="Confirm new password"
              placeholderTextColor={muted}
              autoComplete="new-password"
              editable={!changingPassword}
            />
          </View>

          {passwordError && <Text style={[styles.error, { color: danger }]}>{passwordError}</Text>}
          <Pressable
            onPress={handleChangePassword}
            disabled={!passwordChangeDirty || changingPassword}
            style={({ pressed }) => [
              styles.saveButton,
              { backgroundColor: accent },
              (pressed || !passwordChangeDirty || changingPassword) && styles.dim,
            ]}>
            {changingPassword ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.saveButtonText}>Change Password</Text>
            )}
          </Pressable>

          <View style={styles.section}>
            <Text style={[styles.label, { color: muted }]}>Locked Out?</Text>
            <Text style={[styles.helperText, { color: muted }]}>
              If you can&apos;t sign in to change your password directly, request a reset link by email
              instead.
            </Text>
            <Pressable
              onPress={handleSendReset}
              disabled={sendingReset}
              style={({ pressed }) => [
                styles.secondaryButton,
                { borderColor: accent },
                (pressed || sendingReset) && styles.dim,
              ]}>
              {sendingReset ? (
                <ActivityIndicator color={accent} />
              ) : (
                <Text style={[styles.secondaryButtonText, { color: accent }]}>Send Password Reset Email</Text>
              )}
            </Pressable>
          </View>
        </View>
      </Pressable>
      <Toast message={message} action={action} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  fill: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 8,
    gap: 24,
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
  helperText: {
    fontSize: 13,
    lineHeight: 18,
  },
  error: {
    fontSize: 14,
  },
  saveButton: {
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  dim: {
    opacity: 0.6,
  },
  saveButtonText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
  },
  secondaryButton: {
    borderWidth: 2,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  secondaryButtonText: {
    fontSize: 15,
    fontWeight: '700',
  },
});
