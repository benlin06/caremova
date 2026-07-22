import { useCallback, useEffect, useState } from 'react';

import { useAuth } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';

export type AppUser = {
  id: string;
  name: string;
  email: string;
};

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
      .select('id, name, email')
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

  // Backs the Account settings screen's display-name edit (Part A #8).
  // user_update_self already allows this (auth_id = auth.uid()) — no RLS or
  // migration changes needed.
  const updateName = useCallback(
    async (name: string) => {
      if (!user) return { error: 'Not ready yet' };
      const { data, error } = await supabase
        .from('user')
        .update({ name })
        .eq('id', user.id)
        .select('id, name, email')
        .single();
      if (error) return { error: error.message };
      setUser(data);
      return { error: null };
    },
    [user]
  );

  return { user, loading, updateName };
}
