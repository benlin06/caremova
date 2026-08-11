import * as Linking from 'expo-linking';

// Where the links Supabase emails out should land. Linking.createURL resolves
// to http://localhost:8081/… (or the deployed origin) on web, and
// carethread://… on native.
//
// Both of these have to also be listed as allowed redirect URLs in the
// Supabase dashboard (Authentication → URL Configuration) or Supabase falls
// back to the project's Site URL.
//
// Every URL built here MUST carry a non-empty path. expo-linking's web
// implementation ends with `url.toString().replace(/\/$/, '')`, so
// createURL('/') collapses to the bare origin ("http://localhost:8081" — no
// path, no trailing slash), which matches none of the usual allow-list
// entries (`http://localhost:8081/**` requires a path segment). That silent
// non-match is exactly how the confirmation link ended up bouncing to the
// project's Site URL (localhost:3000) while the password-reset link, which
// has always had a real path, worked fine.

// Used by sign-in.tsx's "Forgot password?" flow — lands on
// app/reset-password.tsx, which reads the recovery token from the URL.
export function resetPasswordRedirectUrl(): string {
  return Linking.createURL('/reset-password');
}

// Used by the sign-up confirmation email — lands on app/confirm-email.tsx,
// which (on native) reads the tokens out of the deep link the same way
// reset-password.tsx does. It deliberately points at a named route rather
// than the app root: see the note above about createURL('/') collapsing to a
// pathless origin.
export function emailConfirmRedirectUrl(): string {
  return Linking.createURL('/confirm-email');
}
