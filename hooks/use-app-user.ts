import { useCallback, useEffect, useState } from 'react';

import { useAuth } from '@/lib/auth-context';
import { resetPasswordRedirectUrl } from '@/lib/reset-password-url';
import { supabase } from '@/lib/supabase';

export type AppUser = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  dob: string | null;
};

export type ProfileEditableFields = {
  name: string;
  phone: string | null;
  dob: string | null;
};

const USER_COLUMNS = 'id, name, email, phone, dob';

// Resolves the auth session to the public.user profile row (public."user".id
// is what every FK in the schema — caretaker_id, logged_by, raised_by, etc. —
// actually points at).
export function useAppUser() {
  const { session } = useAuth();
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!session) {
      setUser(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    supabase
      .from('user')
      .select(USER_COLUMNS)
      .eq('auth_id', session.user.id)
      .single()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (!error) setUser(data);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [session]);

  // Backs the Account settings screen's editable-profile section (name,
  // phone, date of birth). user_update_self already allows this
  // (auth_id = auth.uid()) — no RLS changes needed, just the dob column
  // added by 20260722000000_user_profile_fields.sql.
  const updateProfile = useCallback(
    async (fields: ProfileEditableFields) => {
      if (!user) return { error: 'Not ready yet' };
      const { data, error } = await supabase
        .from('user')
        .update(fields)
        .eq('id', user.id)
        .select(USER_COLUMNS)
        .single();
      if (error) return { error: error.message };
      setUser(data);
      return { error: null };
    },
    [user]
  );

  // Changing email goes through Supabase auth, not a plain update on
  // public."user".email. Supabase's default "secure email change" only
  // updates auth.users.email once the user confirms via a link sent to the
  // new address — public."user".email (a denormalized copy) is kept in sync
  // by the on_auth_user_email_updated trigger
  // (20260722000000_user_profile_fields.sql), so `user` here won't reflect
  // the new address until that confirmation lands and the session refreshes.
  const updateEmail = useCallback(async (email: string) => {
    const { error } = await supabase.auth.updateUser({ email });
    return { error: error?.message ?? null };
  }, []);

  // Sends the same password-recovery email as the sign-in screen's "Forgot
  // password?" (see app/reset-password.tsx) — kept alongside changePassword
  // below as the way in for someone who's locked out and can't sign in to
  // reach Account settings at all.
  const sendPasswordReset = useCallback(async () => {
    if (!user) return { error: 'Not ready yet' };
    const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
      redirectTo: resetPasswordRedirectUrl(),
    });
    return { error: error?.message ?? null };
  }, [user]);

  // Direct in-app password change for a user who's already signed in — no
  // email round-trip. supabase.auth.updateUser({ password }) doesn't itself
  // check the caller knows the *current* password (it trusts the existing
  // session), so that's verified first with signInWithPassword: if it
  // succeeds the current password was right (and it refreshes the session
  // as a side effect, which is harmless here); if it fails, updateUser is
  // never called and the (still-correct) current password is left alone.
  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      if (!user) return { error: 'Not ready yet' };
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: user.email,
        password: currentPassword,
      });
      if (signInError) return { error: 'Current password is incorrect.' };
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      return { error: error?.message ?? null };
    },
    [user]
  );

  return { user, loading, updateProfile, updateEmail, sendPasswordReset, changePassword };
}
