import { useCallback, useEffect, useRef, useState } from 'react';

import { supabase } from '@/lib/supabase';

export type MembershipRole = 'primary_caretaker' | 'caretaker' | 'family' | 'family_admin';

export type CareTeamMember = {
  id: string;
  userId: string;
  name: string;
  role: MembershipRole;
};

const ROLE_ORDER: MembershipRole[] = ['primary_caretaker', 'caretaker', 'family_admin', 'family'];

type MembershipRow = {
  id: string;
  user_id: string;
  role: MembershipRole;
  member: { name: string } | { name: string }[] | null;
};

export function useCareTeam(patientId: string | null) {
  const [members, setMembers] = useState<CareTeamMember[]>([]);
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
      .select('id, user_id, role, member:user_id(name)')
      .eq('patient_id', patientId)
      .eq('status', 'active');
    if (!mountedRef.current) return;
    const rows = (data as MembershipRow[] | null) ?? [];
    const mapped = rows.map((row) => {
      const member = Array.isArray(row.member) ? row.member[0] : row.member;
      return { id: row.id, userId: row.user_id, name: member?.name ?? 'Unknown', role: row.role };
    });
    mapped.sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role));
    setMembers(mapped);
    setLoading(false);
  }, [patientId]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  // Funneled through the leave_care_team() RPC (not a plain delete/update)
  // because the primary_caretaker guard — never letting the sole primary
  // caretaker leave and orphan the patient — is business logic that a
  // row-level policy can't express, so it's enforced server-side instead.
  const leaveCareTeam = useCallback(async (patientId: string) => {
    const { error } = await supabase.rpc('leave_care_team', { p_patient_id: patientId });
    return { error: error?.message ?? null };
  }, []);

  // See transfer_primary_caretaker() in
  // supabase/migrations/20260811020000_direct_and_shift_logging.sql — the
  // role swap (both the caller's own new role and the target's promotion) is
  // atomic server-side, same reasoning as leaveCareTeam above.
  //
  // outgoingRole is where the caller lands. It used to be hardcoded to
  // 'caretaker' server-side, which quietly signed the outgoing primary up for
  // shift work at the exact moment they were stepping back — and left them
  // unable to correct it, having just given away the only role that can
  // change roles.
  const transferPrimaryCaretaker = useCallback(
    async (patientId: string, newMembershipId: string, outgoingRole: MembershipRole) => {
      const { error } = await supabase.rpc('transfer_primary_caretaker', {
        p_patient_id: patientId,
        p_new_membership_id: newMembershipId,
        p_outgoing_role: outgoingRole,
      });
      return { error: error?.message ?? null };
    },
    []
  );

  // Emergency removal — a caretaker who was dismissed, or anyone whose
  // access needs to stop today. A plain delete rather than an RPC, because
  // unlike leaving or transferring there's no multi-row invariant to hold:
  // membership_delete (20260811010000_family_admin_remove_member.sql) says
  // in one expression exactly who may remove whom, including the two rows
  // a family_admin must never touch (the primary_caretaker's, and their
  // own). canRemoveMember() in lib/roles.ts mirrors it for the UI; this
  // call is what actually decides.
  const removeMember = useCallback(async (membershipId: string) => {
    const { error, count } = await supabase
      .from('patient_membership')
      .delete({ count: 'exact' })
      .eq('id', membershipId);
    if (error) return { error: error.message };
    // RLS turns a forbidden delete into a successful no-op, so a zero count
    // is the only signal that the policy refused. Without this the UI would
    // report "Removed X" and then show X still on the team after a refetch.
    if (count === 0) return { error: "You don't have permission to remove that member." };
    return { error: null };
  }, []);

  return { members, loading, refetch, leaveCareTeam, transferPrimaryCaretaker, removeMember };
}
