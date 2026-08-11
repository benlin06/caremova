import { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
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
import { IconSymbol } from '@/components/ui/icon-symbol';
import { ScreenHeader } from '@/components/ui/screen-header';
import { Toast } from '@/components/ui/toast';
import { useThemeColor } from '@/hooks/use-theme-color';
import { useToast } from '@/hooks/use-toast';
import { usePatientContext } from '@/lib/patient-context';
import { useResponsiveLayout } from '@/lib/responsive';

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

// Account settings: editable profile (name, phone, date of birth), plus
// tappable rows into Change Email and Change Password (each its own
// sub-screen — components/profile/change-email-screen.tsx and
// change-password-screen.tsx — same pattern as Appearance/Notifications,
// rather than every field crammed inline on this one screen). Profile
// picture upload isn't built yet — shown as a clearly-labeled "coming soon"
// row rather than a half-working uploader.
export function AccountScreen() {
  const insets = useSafeAreaInsets();
  const { contentWidthStyle } = useResponsiveLayout();
  const router = useRouter();
  const background = useThemeColor({}, 'background');
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const surface = useThemeColor({}, 'surface');
  const accent = useThemeColor({}, 'accent');
  const accentSoft = useThemeColor({}, 'accentSoft');
  const danger = useThemeColor({}, 'danger');

  const { user, updateProfile } = usePatientContext();
  const { message, action, showToast } = useToast();

  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone ?? '');
  const [dob, setDob] = useState<string | null>(user.dob);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Keeps fields in sync if the underlying user changes from elsewhere
  // (e.g. a save here, or the email-change confirmation landing later and
  // refreshing the session).
  useEffect(() => {
    setName(user.name);
    setPhone(user.phone ?? '');
    setDob(user.dob);
  }, [user.name, user.phone, user.dob]);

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

  return (
    <View style={[styles.screen, { backgroundColor: background, paddingTop: insets.top }]}>
      <ScreenHeader title="Account" />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          contentContainerStyle={[styles.content, contentWidthStyle, { paddingBottom: insets.bottom + 32 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
        {/* flexGrow: 1 (styles.fill) is what makes this cover the whole
            scrollable area, including any blank space below the last
            section — without it, this Pressable only sizes to its content,
            so a tap in that leftover space (very possible for this screen's
            varying content length, e.g. once Change Email/Password moved
            out to their own screens shortened it) landed on nothing and the
            keyboard stayed up. */}
        <Pressable style={styles.fill} onPress={Keyboard.dismiss}>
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
          <Text style={[styles.label, { color: muted }]}>Security</Text>
          <View style={[styles.card, { backgroundColor: surface, borderColor: border }]}>
            <Pressable
              onPress={() => router.push('/settings-change-email')}
              style={({ pressed }) => [styles.row, pressed && styles.dim]}>
              <Text style={[styles.rowLabel, { color: text }]}>Change Email</Text>
              <IconSymbol name="chevron.right" size={18} color={muted} />
            </Pressable>
            <Pressable
              onPress={() => router.push('/settings-change-password')}
              style={({ pressed }) => [
                styles.row,
                { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: border },
                pressed && styles.dim,
              ]}>
              <Text style={[styles.rowLabel, { color: text }]}>Change Password</Text>
              <IconSymbol name="chevron.right" size={18} color={muted} />
            </Pressable>
          </View>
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
  // The actual spacing between sections (Display Name, Phone, Date of
  // Birth, Save Profile, Security, ...) has to live here, not on `content`
  // below: contentContainerStyle's `gap` only has an effect between direct
  // children of the ScrollView, and `fill` (wrapping everything so a tap
  // anywhere below the last section still dismisses the keyboard — see the
  // comment above the Pressable that uses this style) is that ScrollView's
  // only direct child. A `gap` on `content` alone was a no-op, which is why
  // this screen still looked squished after the scroll fix.
  fill: {
    flexGrow: 1,
    gap: 28,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  identity: {
    alignItems: 'center',
    paddingVertical: 12,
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
  rowLabel: {
    fontSize: 15,
    fontWeight: '600',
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
