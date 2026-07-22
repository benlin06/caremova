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
  // supabase/migrations/20260721010000_transfer_primary_caretaker.sql — the
  // role swap (both the caller's downgrade and the target's promotion) is
  // atomic server-side, same reasoning as leaveCareTeam above.
  const transferPrimaryCaretaker = useCallback(
    async (patientId: string, newMembershipId: string) => {
      const { error } = await supabase.rpc('transfer_primary_caretaker', {
        p_patient_id: patientId,
        p_new_membership_id: newMembershipId,
      });
      return { error: error?.message ?? null };
    },
    []
  );

  return { members, loading, refetch, leaveCareTeam, transferPrimaryCaretaker };
}
