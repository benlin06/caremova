import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PasswordInput } from '@/components/ui/password-input';
import { emailConfirmRedirectUrl, resetPasswordRedirectUrl } from '@/lib/auth-redirect-urls';
import { supabase } from '@/lib/supabase';

type Mode = 'signIn' | 'signUp' | 'forgotPassword';

export default function SignInScreen() {
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<Mode>('signIn');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  // Set once a sign-up has been accepted but the account still needs its
  // email confirmed. Nothing else can be done from this screen until the
  // link is clicked, so it takes over the form rather than sitting as an
  // alert the user dismisses and then stares at a sign-in form wondering
  // whether it worked.
  const [confirmationSentTo, setConfirmationSentTo] = useState<string | null>(null);
  const [resendState, setResendState] = useState<'idle' | 'sending' | 'sent'>('idle');

  const showError = (title: string, message: string) => {
    if (Platform.OS === 'web') {
      window.alert(`${title}\n\n${message}`);
    } else {
      Alert.alert(title, message);
    }
  };

  const handleForgotPassword = async () => {
    if (!email.trim()) {
      showError('Missing info', 'Enter your email.');
      return;
    }
    setIsSubmitting(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: resetPasswordRedirectUrl(),
      });
      if (error) {
        showError('Couldn\'t send reset email', error.message);
        return;
      }
      setResetSent(true);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendConfirmation = async () => {
    if (!confirmationSentTo) return;
    setResendState('sending');
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: confirmationSentTo,
      options: { emailRedirectTo: emailConfirmRedirectUrl() },
    });
    if (error) {
      setResendState('idle');
      showError('Couldn\'t resend', error.message);
      return;
    }
    setResendState('sent');
  };

  const backToSignIn = () => {
    setConfirmationSentTo(null);
    setResendState('idle');
    setMode('signIn');
  };

  const handleSubmit = async () => {
    if (mode === 'forgotPassword') {
      await handleForgotPassword();
      return;
    }
    if (!email.trim() || !password) {
      showError('Missing info', 'Enter an email and password.');
      return;
    }
    setIsSubmitting(true);
    try {
      if (mode === 'signIn') {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) showError('Sign in failed', error.message);
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { name: name.trim() },
            emailRedirectTo: emailConfirmRedirectUrl(),
          },
        });
        if (error) {
          showError('Sign up failed', error.message);
        } else if (!data.session) {
          // No session means the project has "Confirm email" on, so the
          // account exists but can't be used yet. This is also what Supabase
          // returns for an email that's already registered (it deliberately
          // won't say which) — showing the same screen either way is both
          // correct for the new-signup case and the right non-answer for the
          // other one.
          setConfirmationSentTo(email.trim());
          setResendState('idle');
          setPassword('');
        }
        // A session here means confirmation is off and app/_layout.tsx will
        // route straight into the app — nothing to do.
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <View style={styles.form}>
        <Text style={styles.title}>CareThread</Text>

        {confirmationSentTo ? (
          <>
            <Text style={styles.subtitle}>Check your email</Text>
            <Text style={styles.helperText}>
              We sent a confirmation link to {confirmationSentTo}. Open it to activate your
              account, then sign in.
            </Text>
            <Pressable
              style={({ pressed }) => [
                styles.button,
                (pressed || resendState !== 'idle') && styles.buttonDim,
              ]}
              disabled={resendState !== 'idle'}
              onPress={handleResendConfirmation}>
              {resendState === 'sending' ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.buttonText}>
                  {resendState === 'sent' ? 'Email sent' : 'Resend confirmation email'}
                </Text>
              )}
            </Pressable>
            <Pressable style={styles.switchMode} onPress={backToSignIn}>
              <Text style={styles.switchModeText}>Back to sign in</Text>
            </Pressable>
          </>
        ) : mode === 'forgotPassword' ? (
          resetSent ? (
            <>
              <Text style={styles.subtitle}>Check your email</Text>
              <Text style={styles.helperText}>
                If an account exists for {email.trim()}, we&apos;ve sent a link to reset your password.
              </Text>
              <Pressable
                style={styles.switchMode}
                onPress={() => {
                  setMode('signIn');
                  setResetSent(false);
                }}>
                <Text style={styles.switchModeText}>Back to sign in</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={styles.subtitle}>Reset your password</Text>
              <Text style={styles.helperText}>
                Enter your email and we&apos;ll send you a link to set a new password.
              </Text>
              <TextInput
                style={styles.input}
                placeholder="Email"
                placeholderTextColor="#8a8a8e"
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                value={email}
                onChangeText={setEmail}
              />
              <Pressable
                style={({ pressed }) => [styles.button, (pressed || isSubmitting) && styles.buttonDim]}
                disabled={isSubmitting}
                onPress={handleSubmit}>
                {isSubmitting ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.buttonText}>Send Reset Link</Text>
                )}
              </Pressable>
              <Pressable style={styles.switchMode} onPress={() => setMode('signIn')}>
                <Text style={styles.switchModeText}>Back to sign in</Text>
              </Pressable>
            </>
          )
        ) : (
          <>
            <Text style={styles.subtitle}>
              {mode === 'signIn' ? 'Sign in to your account' : 'Create an account'}
            </Text>

            {mode === 'signUp' && (
              <TextInput
                style={styles.input}
                placeholder="Name"
                placeholderTextColor="#8a8a8e"
                autoCapitalize="words"
                autoComplete="name"
                value={name}
                onChangeText={setName}
              />
            )}
            <TextInput
              style={styles.input}
              placeholder="Email"
              placeholderTextColor="#8a8a8e"
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
            />
            <PasswordInput
              style={styles.input}
              iconColor="#8a8a8e"
              placeholder="Password"
              placeholderTextColor="#8a8a8e"
              autoComplete={mode === 'signIn' ? 'password' : 'new-password'}
              value={password}
              onChangeText={setPassword}
            />

            {mode === 'signIn' && (
              <Pressable style={styles.forgotPassword} onPress={() => setMode('forgotPassword')}>
                <Text style={styles.switchModeText}>Forgot password?</Text>
              </Pressable>
            )}

            <Pressable
              style={({ pressed }) => [styles.button, (pressed || isSubmitting) && styles.buttonDim]}
              disabled={isSubmitting}
              onPress={handleSubmit}>
              {isSubmitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.buttonText}>{mode === 'signIn' ? 'Sign In' : 'Sign Up'}</Text>
              )}
            </Pressable>

            <Pressable
              style={styles.switchMode}
              onPress={() => setMode(mode === 'signIn' ? 'signUp' : 'signIn')}>
              <Text style={styles.switchModeText}>
                {mode === 'signIn'
                  ? "Don't have an account? Sign up"
                  : 'Already have an account? Sign in'}
              </Text>
            </Pressable>
          </>
        )}
      </View>
    </KeyboardAvoidingView>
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
  },
  subtitle: {
    fontSize: 16,
    textAlign: 'center',
    color: '#8a8a8e',
    marginBottom: 12,
  },
  helperText: {
    fontSize: 14,
    textAlign: 'center',
    color: '#8a8a8e',
    marginBottom: 4,
  },
  forgotPassword: {
    alignSelf: 'flex-end',
    paddingVertical: 4,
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
  switchMode: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  switchModeText: {
    color: '#2f6f5e',
    fontSize: 14,
  },
});
