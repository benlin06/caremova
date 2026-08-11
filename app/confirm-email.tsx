import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';

// Where the sign-up confirmation email lands (see emailConfirmRedirectUrl in
// lib/auth-redirect-urls.ts). Deliberately a real named route rather than the
// app root: expo-linking's createURL('/') collapses to a pathless origin on
// web, which no sane Supabase allow-list entry matches, so Supabase quietly
// fell back to the project's Site URL instead — the localhost:3000 bounce
// this screen exists to fix.
//
// Registered OUTSIDE both Stack.Protected groups in app/_layout.tsx for the
// same reason app/reset-password.tsx is: confirming flips `session` from
// null to a real session partway through, and a guarded route would yank the
// user off this screen mid-flow.
//
// Web: lib/supabase.ts's `detectSessionInUrl: true` parses the
// #access_token=…&type=signup fragment automatically. Native: there's no
// `window.location` for the SDK to read, so this screen parses the incoming
// deep link itself and calls setSession — same split as reset-password.tsx.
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

export default function ConfirmEmailScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { session, isLoading } = useAuth();
  const linkedUrl = Linking.useURL();
  const nativeUrl = Platform.OS === 'web' ? null : linkedUrl;

  const [resolvingLink, setResolvingLink] = useState(Platform.OS !== 'web');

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

  const loading = isLoading || resolvingLink;

  return (
    <View style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <View style={styles.form}>
        <Text style={styles.title}>CareThread</Text>

        {loading ? (
          <ActivityIndicator style={styles.spinner} />
        ) : session ? (
          <>
            <Text style={styles.subtitle}>Email confirmed</Text>
            <Text style={styles.helperText}>
              Your account is active. Continue to get started.
            </Text>
            <Pressable style={styles.button} onPress={() => router.replace('/')}>
              <Text style={styles.buttonText}>Continue</Text>
            </Pressable>
          </>
        ) : (
          <>
            <Text style={styles.subtitle}>This link is invalid or has expired</Text>
            <Text style={styles.helperText}>
              Confirmation links only work once and expire after a while. Sign in to have a new one
              sent.
            </Text>
            <Pressable style={styles.button} onPress={() => router.replace('/sign-in')}>
              <Text style={styles.buttonText}>Back to Sign In</Text>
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
  button: {
    backgroundColor: '#2f6f5e',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
