import { useEffect, useState } from 'react';
import { ActivityIndicator, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/ui/screen-header';
import { Toast } from '@/components/ui/toast';
import { useThemeColor } from '@/hooks/use-theme-color';
import { useToast } from '@/hooks/use-toast';
import { usePatientContext } from '@/lib/patient-context';
import { useResponsiveLayout } from '@/lib/responsive';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Split out of the old single-screen Account layout so this has room to
// breathe (see components/profile/account-screen.tsx) — reached via its
// "Change Email" row, same pattern as Appearance/Notifications.
export function ChangeEmailScreen() {
  const insets = useSafeAreaInsets();
  const { contentWidthStyle } = useResponsiveLayout();
  const background = useThemeColor({}, 'background');
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const surface = useThemeColor({}, 'surface');
  const accent = useThemeColor({}, 'accent');
  const danger = useThemeColor({}, 'danger');

  const { user, updateEmail } = usePatientContext();
  const { message, action, showToast } = useToast();

  const [email, setEmail] = useState(user.email);
  const [savingEmail, setSavingEmail] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);

  useEffect(() => {
    setEmail(user.email);
  }, [user.email]);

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

  return (
    <View style={[styles.screen, { backgroundColor: background, paddingTop: insets.top }]}>
      <ScreenHeader title="Change Email" />
      <Pressable style={styles.fill} onPress={Keyboard.dismiss}>
        <View style={[styles.content, contentWidthStyle]}>
          <Text style={[styles.label, { color: muted }]}>Current Email</Text>
          <Text style={[styles.currentEmail, { color: text }]}>{user.email}</Text>

          <Text style={[styles.label, styles.newLabel, { color: muted }]}>New Email</Text>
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
    gap: 8,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  newLabel: {
    marginTop: 16,
  },
  currentEmail: {
    fontSize: 16,
    fontWeight: '600',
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
    marginTop: 8,
  },
  dim: {
    opacity: 0.6,
  },
  saveButtonText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
  },
});
