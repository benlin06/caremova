import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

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

// First pass at Account settings (Part A #8): editable display name plus
// read-only email. Profile picture upload isn't built yet — shown as a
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

  const { user, updateUserName } = usePatientContext();
  const [name, setName] = useState(user.name);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const { message, action, showToast } = useToast();

  // Keeps the field in sync if the name changes from elsewhere (e.g. saved
  // successfully, which also updates user.name via context).
  useEffect(() => {
    setName(user.name);
  }, [user.name]);

  const trimmed = name.trim();
  const dirty = trimmed.length > 0 && trimmed !== user.name;

  const handleSave = async () => {
    if (!dirty) return;
    setSubmitting(true);
    setErrorMessage(null);
    const result = await updateUserName(trimmed);
    setSubmitting(false);
    if (result.error) {
      setErrorMessage(result.error);
      return;
    }
    showToast('Name updated');
  };

  return (
    <View style={[styles.screen, { backgroundColor: background, paddingTop: insets.top }]}>
      <ScreenHeader title="Account" />
      <View style={styles.content}>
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
            editable={!submitting}
          />
          {errorMessage && <Text style={[styles.error, { color: danger }]}>{errorMessage}</Text>}
          <Pressable
            onPress={handleSave}
            disabled={!dirty || submitting}
            style={({ pressed }) => [
              styles.saveButton,
              { backgroundColor: accent },
              (pressed || !dirty || submitting) && styles.dim,
            ]}>
            {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveButtonText}>Save</Text>}
          </Pressable>
        </View>

        <View style={styles.section}>
          <Text style={[styles.label, { color: muted }]}>Email</Text>
          <View style={[styles.readonlyRow, { backgroundColor: surface, borderColor: border }]}>
            <Text style={[styles.readonlyText, { color: text }]}>{user.email}</Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.label, { color: muted }]}>Profile Picture</Text>
          <View style={[styles.readonlyRow, { backgroundColor: surface, borderColor: border }]}>
            <Text style={[styles.readonlyText, { color: muted }]}>Coming soon</Text>
          </View>
        </View>
      </View>
      <Toast message={message} action={action} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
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
  readonlyRow: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 14,
  },
  readonlyText: {
    fontSize: 15,
  },
});
