import * as Linking from 'expo-linking';

// Where the links Supabase emails out should land. Linking.createURL resolves
// to http://localhost:8081/… (or the deployed origin) on web, and
// carethread://… on native.
//
// Both of these have to also be listed as allowed redirect URLs in the
// Supabase dashboard (Authentication → URL Configuration) or Supabase falls
// back to the project's Site URL.

// Used by sign-in.tsx's "Forgot password?" flow — lands on
// app/reset-password.tsx, which reads the recovery token from the URL.
export function resetPasswordRedirectUrl(): string {
  return Linking.createURL('/reset-password');
}

// Used by the sign-up confirmation email. There's no dedicated screen to
// land on: app/_layout.tsx routes on session state, so arriving at the root
// with a confirmed session drops the user straight into the app.
export function emailConfirmRedirectUrl(): string {
  return Linking.createURL('/');
}
