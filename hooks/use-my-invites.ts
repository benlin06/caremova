import { useCallback, useEffect, useState } from 'react';

import type { MembershipRole } from '@/hooks/use-care-team';
import { supabase } from '@/lib/supabase';

export type MyPendingInvite = {
  id: string;
  role: MembershipRole;
  patientName: string;
  inviterName: string;
  createdAt: string;
};

type MyPendingInviteRow = {
  id: string;
  role: MembershipRole;
  created_at: string;
  patient: { name: string } | { name: string }[] | null;
  inviter: { name: string } | { name: string }[] | null;
};

function first<T>(value: T | T[] | null): T | null {
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

// Invites addressed to the current user (patient_membership rows where
// user_id = them, status = 'pending'). No new RLS was needed for this one:
// membership_select already lets you read your own rows regardless of
// status (20260714000000_initial_schema.sql).
export function useMyInvites(userId: string | null) {
  const [invites, setInvites] = useState<MyPendingInvite[]>([]);
  const [loading, setLoading] = useState(true);

  const refetch = useCallback(async () => {
    if (!userId) {
      setInvites([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data } = await supabase
      .from('patient_membership')
      .select('id, role, created_at, patient:patient_id(name), inviter:invited_by(name)')
      .eq('user_id', userId)
      .eq('status', 'pending')
      .order('created_at', { ascending: false });
    const rows = (data as MyPendingInviteRow[] | null) ?? [];
    setInvites(
      rows.map((row) => {
        const patient = first(row.patient);
        const inviter = first(row.inviter);
        return {
          id: row.id,
          role: row.role,
          patientName: patient?.name ?? 'Unknown',
          inviterName: inviter?.name ?? 'Unknown',
          createdAt: row.created_at,
        };
      })
    );
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const accept = useCallback(async (id: string) => {
    const { error } = await supabase.rpc('accept_invite', { p_membership_id: id });
    if (error) return { error: error.message };
    setInvites((prev) => prev.filter((i) => i.id !== id));
    return { error: null };
  }, []);

  const decline = useCallback(async (id: string) => {
    const { error } = await supabase.rpc('decline_invite', { p_membership_id: id });
    if (error) return { error: error.message };
    setInvites((prev) => prev.filter((i) => i.id !== id));
    return { error: null };
  }, []);

  return { invites, loading, refetch, accept, decline };
}
