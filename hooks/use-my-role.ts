import { useCallback, useEffect, useState } from 'react';

import type { MembershipRole } from '@/hooks/use-care-team';
import { supabase } from '@/lib/supabase';

// Thin wrapper around the my_role() SQL helper (see
// supabase/migrations/20260714000000_initial_schema.sql) — lets the client
// ask "what's my role on this patient" without re-deriving it from the
// full roster, so gating the Invite button/pending-invites view doesn't
// need patient_membership.user_id exposed anywhere on the client.
export function useMyRole(patientId: string | null) {
  const [role, setRole] = useState<MembershipRole | null>(null);
  const [loading, setLoading] = useState(true);

  const refetch = useCallback(async () => {
    if (!patientId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data } = await supabase.rpc('my_role', { p_patient_id: patientId });
    setRole((data as MembershipRole | null) ?? null);
    setLoading(false);
  }, [patientId]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  return { role, loading, refetch };
}
