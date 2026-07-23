import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DateField } from '@/components/ui/date-field';
import { ScreenHeader } from '@/components/ui/screen-header';
import { Toast } from '@/components/ui/toast';
import { useThemeColor } from '@/hooks/use-theme-color';
import { useToast } from '@/hooks/use-toast';
import { usePatientContext } from '@/lib/patient-context';

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Account settings (Part A #8): editable profile (name, phone, date of
// birth), email change with Supabase's standard re-verification, a direct
// in-app password change (current + new password, via changePassword in
// use-app-user.ts), and — for the locked-out-and-can't-sign-in case that
// direct change can't help with — the same resetPasswordForEmail()-then-
// app/reset-password.tsx email flow as the sign-in screen's "Forgot
// password?". Profile picture upload isn't built yet — shown as a
// clearly-labeled "coming soon" row rather than a half-working uploader.
export function AccountScreen() {
  const insets = useSafeAreaInsets();
  const background = useThemeColor({}, 'background');
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const surface = useThemeColor({}, 'surface');
  const accent = useThemeColor({}, 'accent');
  const accentSoft = useThemeColor({}, 'accentSoft');
  const danger = useThemeColor({}, 'danger');

  const { user, updateProfile, updateEmail, sendPasswordReset, changePassword } = usePatientContext();
  const { message, action, showToast } = useToast();

  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone ?? '');
  const [dob, setDob] = useState<string | null>(user.dob);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [email, setEmail] = useState(user.email);
  const [savingEmail, setSavingEmail] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);

  const [sendingReset, setSendingReset] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Keeps fields in sync if the underlying user changes from elsewhere
  // (e.g. a save here, or the email-change confirmation landing later and
  // refreshing the session).
  useEffect(() => {
    setName(user.name);
    setPhone(user.phone ?? '');
    setDob(user.dob);
  }, [user.name, user.phone, user.dob]);
  useEffect(() => {
    setEmail(user.email);
  }, [user.email]);

  const trimmedName = name.trim();
  const trimmedPhone = phone.trim();
  const profileDirty =
    trimmedName.length > 0 &&
    (trimmedName !== user.name || trimmedPhone !== (user.phone ?? '') || dob !== user.dob);

  const handleSaveProfile = async () => {
    if (!profileDirty) return;
    setSavingProfile(true);
    setProfileError(null);
    const result = await updateProfile({ name: trimmedName, phone: trimmedPhone || null, dob });
    setSavingProfile(false);
    if (result.error) {
      setProfileError(result.error);
      return;
    }
    showToast('Profile updated');
  };

  const trimmedEmail = email.trim();
  const emailDirty = trimmedEmail.length > 0 && trimmedEmail !== user.email;

  const handleSaveEmail = async () => {
    if (!emailDirty) return;
    if (!EMAIL_RE.test(trimmedEmail)) {
      setEmailError('Enter a valid email address.');
      return;
    }
    setSavingEmail(true);
    setEmailError(null);
    const result = await updateEmail(trimmedEmail);
    setSavingEmail(false);
    if (result.error) {
      setEmailError(result.error);
      return;
    }
    showToast('Check your inbox to confirm your new email');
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

  return (
    <View style={[styles.screen, { backgroundColor: background, paddingTop: insets.top }]}>
      <ScreenHeader title="Account" />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
        <Pressable onPress={Keyboard.dismiss}>
        <View style={styles.identity}>
          <View style={[styles.avatar, { backgroundColor: accentSoft }]}>
            <Text style={[styles.initials, { color: accent }]}>{initials(user.name)}</Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.label, { color: muted }]}>Display Name</Text>
          <TextInput
            style={[styles.input, { color: text, borderColor: border, backgroundColor: surface }]}
            value={name}
            onChangeText={setName}
            placeholder="Your name"
            placeholderTextColor={muted}
            editable={!savingProfile}
          />
        </View>

        <View style={styles.section}>
          <Text style={[styles.label, { color: muted }]}>Phone</Text>
          <TextInput
            style={[styles.input, { color: text, borderColor: border, backgroundColor: surface }]}
            value={phone}
            onChangeText={setPhone}
            placeholder="Optional"
            placeholderTextColor={muted}
            keyboardType="phone-pad"
            editable={!savingProfile}
          />
        </View>

        <View style={styles.section}>
          <Text style={[styles.label, { color: muted }]}>Date of Birth</Text>
          <DateField value={dob} onChange={setDob} disabled={savingProfile} />
        </View>

        {profileError && <Text style={[styles.error, { color: danger }]}>{profileError}</Text>}
        <Pressable
          onPress={handleSaveProfile}
          disabled={!profileDirty || savingProfile}
          style={({ pressed }) => [
            styles.saveButton,
            { backgroundColor: accent },
            (pressed || !profileDirty || savingProfile) && styles.dim,
          ]}>
          {savingProfile ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveButtonText}>Save Profile</Text>}
        </Pressable>

        <View style={styles.section}>
          <Text style={[styles.label, { color: muted }]}>Email</Text>
          <TextInput
            style={[styles.input, { color: text, borderColor: border, backgroundColor: surface }]}
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            placeholderTextColor={muted}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            editable={!savingEmail}
          />
          <Text style={[styles.helperText, { color: muted }]}>
            Changing this sends a confirmation link to the new address — nothing changes until you click it.
          </Text>
          {emailError && <Text style={[styles.error, { color: danger }]}>{emailError}</Text>}
          <Pressable
            onPress={handleSaveEmail}
            disabled={!emailDirty || savingEmail}
            style={({ pressed }) => [
              styles.saveButton,
              { backgroundColor: accent },
              (pressed || !emailDirty || savingEmail) && styles.dim,
            ]}>
            {savingEmail ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveButtonText}>Change Email</Text>}
          </Pressable>
        </View>

        <View style={styles.section}>
          <Text style={[styles.label, { color: muted }]}>Change Password</Text>
          <TextInput
            style={[styles.input, { color: text, borderColor: border, backgroundColor: surface }]}
            value={currentPassword}
            onChangeText={setCurrentPassword}
            placeholder="Current password"
            placeholderTextColor={muted}
            autoComplete="current-password"
            secureTextEntry
            editable={!changingPassword}
          />
          <TextInput
            style={[styles.input, { color: text, borderColor: border, backgroundColor: surface }]}
            value={newPassword}
            onChangeText={setNewPassword}
            placeholder="New password"
            placeholderTextColor={muted}
            autoComplete="new-password"
            secureTextEntry
            editable={!changingPassword}
          />
          <TextInput
            style={[styles.input, { color: text, borderColor: border, backgroundColor: surface }]}
            value={confirmNewPassword}
            onChangeText={setConfirmNewPassword}
            placeholder="Confirm new password"
            placeholderTextColor={muted}
            autoComplete="new-password"
            secureTextEntry
            editable={!changingPassword}
          />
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
        </View>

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

        <View style={styles.section}>
          <Text style={[styles.label, { color: muted }]}>Profile Picture</Text>
          <View style={[styles.readonlyRow, { backgroundColor: surface, borderColor: border }]}>
            <Text style={[styles.readonlyText, { color: muted }]}>Coming soon</Text>
          </View>
        </View>
        </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
      <Toast message={message} action={action} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 8,
    gap: 24,
  },
  identity: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: {
    fontSize: 24,
    fontWeight: '700',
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
  readonlyRow: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 14,
  },
  readonlyText: {
    fontSize: 15,
  },
});
