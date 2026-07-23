import * as Linking from 'expo-linking';

// Shared by sign-in.tsx and account-screen.tsx — both trigger the same
// supabase.auth.resetPasswordForEmail() call and need it to redirect to the
// same place: app/reset-password.tsx. Linking.createURL resolves to
// http://localhost:8081/reset-password (or the deployed origin) on web, and
// carethread://reset-password on native.
export function resetPasswordRedirectUrl(): string {
  return Linking.createURL('/reset-password');
}
