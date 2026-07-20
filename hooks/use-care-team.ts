import { useCallback, useEffect, useRef, useState } from 'react';

import { supabase } from '@/lib/supabase';

export type MembershipRole = 'primary_caretaker' | 'caretaker' | 'family' | 'family_admin';

export type CareTeamMember = {
  id: string;
  name: string;
  role: MembershipRole;
};

const ROLE_ORDER: MembershipRole[] = ['primary_caretaker', 'caretaker', 'family_admin', 'family'];

type MembershipRow = {
  id: string;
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
      .select('id, role, member:user_id(name)')
      .eq('patient_id', patientId)
      .eq('status', 'active');
    if (!mountedRef.current) return;
    const rows = (data as MembershipRow[] | null) ?? [];
    const mapped = rows.map((row) => {
      const member = Array.isArray(row.member) ? row.member[0] : row.member;
      return { id: row.id, name: member?.name ?? 'Unknown', role: row.role };
    });
    mapped.sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role));
    setMembers(mapped);
    setLoading(false);
  }, [patientId]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  return { members, loading, refetch };
}
