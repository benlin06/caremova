import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PasswordInput } from '@/components/ui/password-input';
import { useAuth } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';

// Reached from the password-recovery email link (both the sign-in screen's
// "Forgot password?" and Account settings' "Reset Password" send the same
// email via supabase.auth.resetPasswordForEmail, redirectTo'd here). This
// route is deliberately registered OUTSIDE both Stack.Protected groups in
// app/_layout.tsx: the recovery link flips `session` from null to a real
// (recovery) session partway through this flow, and if this screen lived
// inside a guarded group, that flip would yank the user to a different
// screen mid-flow before they'd set a new password — the exact failure this
// was built to fix.
//
// Web: lib/supabase.ts's `detectSessionInUrl: true` parses the
// #access_token=...&type=recovery fragment automatically and establishes
// the session. Native: there's no `window.location` for the SDK to read, so
// this screen parses the incoming deep link itself and calls setSession.
function parseTokensFromUrl(url: string): { access_token: string; refresh_token: string } | null {
  const hashIndex = url.indexOf('#');
  const queryIndex = url.indexOf('?');
  const paramsStart = hashIndex >= 0 ? hashIndex + 1 : queryIndex >= 0 ? queryIndex + 1 : -1;
  if (paramsStart < 0) return null;
  const params = new URLSearchParams(url.slice(paramsStart));
  const access_token = params.get('access_token');
  const refresh_token = params.get('refresh_token');
  if (!access_token || !refresh_token) return null;
  return { access_token, refresh_token };
}

export default function ResetPasswordScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { session, isLoading } = useAuth();
  // Called unconditionally (Rules of Hooks) but only consulted on native —
  // web establishes its session via lib/supabase.ts's detectSessionInUrl.
  const linkedUrl = Linking.useURL();
  const nativeUrl = Platform.OS === 'web' ? null : linkedUrl;

  const [resolvingLink, setResolvingLink] = useState(Platform.OS !== 'web');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    if (session) {
      setResolvingLink(false);
      return;
    }
    if (!nativeUrl) return;
    const tokens = parseTokensFromUrl(nativeUrl);
    if (!tokens) {
      setResolvingLink(false);
      return;
    }
    supabase.auth.setSession(tokens).finally(() => setResolvingLink(false));
  }, [nativeUrl, session]);

  const handleSubmit = async () => {
    if (password.length < 6) {
      setErrorMessage('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage("Passwords don't match.");
      return;
    }
    setSubmitting(true);
    setErrorMessage(null);
    const { error } = await supabase.auth.updateUser({ password });
    setSubmitting(false);
    if (error) {
      setErrorMessage(error.message);
      return;
    }
    setSuccess(true);
  };

  const loading = isLoading || resolvingLink;

  return (
    <View style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <View style={styles.form}>
        <Text style={styles.title}>CareThread</Text>

        {loading ? (
          <ActivityIndicator style={styles.spinner} />
        ) : success ? (
          <>
            <Text style={styles.subtitle}>Password updated</Text>
            <Text style={styles.helperText}>You&apos;re all set — continue into your account.</Text>
            <Pressable style={styles.button} onPress={() => router.replace('/')}>
              <Text style={styles.buttonText}>Continue</Text>
            </Pressable>
          </>
        ) : !session ? (
          <>
            <Text style={styles.subtitle}>This link is invalid or has expired</Text>
            <Text style={styles.helperText}>
              Password reset links only work once and expire after a while. Request a new one from the
              sign-in screen.
            </Text>
            <Pressable style={styles.button} onPress={() => router.replace('/sign-in')}>
              <Text style={styles.buttonText}>Back to Sign In</Text>
            </Pressable>
          </>
        ) : (
          <>
            <Text style={styles.subtitle}>Set a new password</Text>
            <PasswordInput
              style={styles.input}
              iconColor="#8a8a8e"
              placeholder="New password"
              placeholderTextColor="#8a8a8e"
              autoComplete="new-password"
              value={password}
              onChangeText={setPassword}
            />
            <PasswordInput
              style={styles.input}
              iconColor="#8a8a8e"
              placeholder="Confirm new password"
              placeholderTextColor="#8a8a8e"
              autoComplete="new-password"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              onSubmitEditing={handleSubmit}
            />
            {errorMessage && <Text style={styles.error}>{errorMessage}</Text>}
            <Pressable
              style={({ pressed }) => [styles.button, (pressed || submitting) && styles.buttonDim]}
              disabled={submitting}
              onPress={handleSubmit}>
              {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Save Password</Text>}
            </Pressable>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
  },
  form: {
    // Capped and centered so the form stays a form on a desktop window
    // instead of a single row of 1400px-wide inputs. No effect on a phone,
    // where the viewport is narrower than this anyway.
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    paddingHorizontal: 24,
    gap: 12,
  },
  title: {
    fontSize: 32,
    fontWeight: '700',
    textAlign: 'center',
    color: '#2f6f5e',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
    color: '#1c1c1e',
  },
  helperText: {
    fontSize: 14,
    textAlign: 'center',
    color: '#8a8a8e',
    marginBottom: 8,
  },
  spinner: {
    marginTop: 24,
  },
  input: {
    borderWidth: 1,
    borderColor: '#c7c7cc',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: '#1c1c1e',
    backgroundColor: '#fff',
  },
  error: {
    color: '#c0392b',
    fontSize: 14,
    textAlign: 'center',
  },
  button: {
    backgroundColor: '#2f6f5e',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  buttonDim: {
    opacity: 0.7,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
