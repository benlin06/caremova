import { useCallback, useEffect, useRef, useState } from 'react';

import type { MembershipRole } from '@/hooks/use-care-team';
import { supabase } from '@/lib/supabase';

export type PendingInvite = {
  id: string;
  role: MembershipRole;
  email: string;
  name: string;
  invitedByName: string;
  createdAt: string;
};

type PendingInviteRow = {
  id: string;
  role: MembershipRole;
  created_at: string;
  invitee: { name: string; email: string } | { name: string; email: string }[] | null;
  inviter: { name: string } | { name: string }[] | null;
};

function first<T>(value: T | T[] | null): T | null {
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

// Outstanding (status = 'pending') invites for one patient — the roster a
// primary_caretaker/family_admin manages from the Care Team section, plus
// the mutations that create and revoke them. Reading the invitee's
// name/email here relies on the can_manage_invite() RLS addition in
// 20260720000000_invite_lookup_and_pending_visibility.sql.
export function useInvites(patientId: string | null, currentUserId: string | null) {
  const [invites, setInvites] = useState<PendingInvite[]>([]);
  const [loading, setLoading] = useState(true);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refetch = useCallback(async () => {
    if (!patientId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data } = await supabase
      .from('patient_membership')
      .select('id, role, created_at, invitee:user_id(name, email), inviter:invited_by(name)')
      .eq('patient_id', patientId)
      .eq('status', 'pending')
      .order('created_at', { ascending: false });
    if (!mountedRef.current) return;
    const rows = (data as PendingInviteRow[] | null) ?? [];
    setInvites(
      rows.map((row) => {
        const invitee = first(row.invitee);
        const inviter = first(row.inviter);
        return {
          id: row.id,
          role: row.role,
          email: invitee?.email ?? 'Unknown',
          name: invitee?.name ?? 'Unknown',
          invitedByName: inviter?.name ?? 'Unknown',
          createdAt: row.created_at,
        };
      })
    );
    setLoading(false);
  }, [patientId]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  // Looks up the invitee by email, then either inserts a fresh pending
  // membership row or — if a prior invite to the same person was revoked —
  // reactivates that row instead of inserting a duplicate (patient_id,
  // user_id is unique). Returns needsSignup: true when no account exists
  // yet for that email, so the caller can show an inline message rather
  // than a generic error.
  const sendInvite = useCallback(
    async (email: string, role: MembershipRole): Promise<{ error: string | null; needsSignup?: boolean }> => {
      if (!patientId || !currentUserId) return { error: 'Not ready yet' };

      const { data: targetUserId, error: lookupError } = await supabase.rpc('lookup_user_id_by_email', {
        p_patient_id: patientId,
        p_email: email,
      });
      if (lookupError) return { error: lookupError.message };
      if (!targetUserId) return { error: null, needsSignup: true };

      const { data: existing, error: existingError } = await supabase
        .from('patient_membership')
        .select('id, status')
        .eq('patient_id', patientId)
        .eq('user_id', targetUserId)
        .maybeSingle();
      if (existingError) return { error: existingError.message };

      if (existing?.status === 'active') return { error: 'This person is already on the care team.' };
      if (existing?.status === 'pending') return { error: 'An invite is already pending for this person.' };

      if (existing) {
        // A family_admin's update authority only covers 'family'-role rows
        // (membership_update's RLS check). Reactivating a row whose role
        // is something else (e.g. a caretaker invite from the
        // primary_caretaker, later revoked) matches zero rows under RLS
        // rather than raising an error — Postgrest reports that as
        // `error: null`, so the affected row must be read back with
        // .select() to tell "updated" apart from "silently blocked".
        const { data, error } = await supabase
          .from('patient_membership')
          .update({ status: 'pending', role, invited_by: currentUserId })
          .eq('id', existing.id)
          .select('id');
        if (error) return { error: error.message };
        if (!data || data.length === 0) {
          return { error: "You don't have permission to invite this person at that role." };
        }
      } else {
        const { error } = await supabase
          .from('patient_membership')
          .insert({ patient_id: patientId, user_id: targetUserId, role, status: 'pending', invited_by: currentUserId });
        if (error) return { error: error.message };
      }

      await refetch();
      return { error: null };
    },
    [patientId, currentUserId, refetch]
  );

  const cancelInvite = useCallback(
    async (membershipId: string) => {
      setInvites((prev) => prev.filter((i) => i.id !== membershipId));
      // See the comment in sendInvite: a family_admin can only revoke
      // 'family'-role invites, and a blocked update on a different role
      // matches zero rows rather than erroring, so success is judged by
      // whether a row actually came back from .select(), not by the
      // absence of an `error`.
      const { data, error } = await supabase
        .from('patient_membership')
        .update({ status: 'revoked' })
        .eq('id', membershipId)
        .select('id');
      if (error) {
        await refetch();
        return { error: error.message };
      }
      if (!data || data.length === 0) {
        await refetch();
        return { error: "You don't have permission to cancel this invite." };
      }
      return { error: null };
    },
    [refetch]
  );

  return { invites, loading, refetch, sendInvite, cancelInvite };
}
