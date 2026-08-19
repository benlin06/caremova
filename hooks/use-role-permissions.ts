import { useCallback, useEffect, useState } from 'react';

import { CAPABILITY_KEYS, CONFIGURABLE_ROLES, type CapabilityKey, type ConfigurableRole } from '@/lib/role-capabilities';
import { supabase } from '@/lib/supabase';

export type RoleCapabilityMatrix = Record<ConfigurableRole, Record<CapabilityKey, boolean>>;

type EffectiveRow = { role: ConfigurableRole } & Record<CapabilityKey, boolean>;

// The Permissions screen's data source: the effective (defaults-merged)
// capability matrix for a patient's three configurable roles, plus a
// per-toggle setter. Restricted to primary_caretaker server-side —
// effective_role_capabilities() and set_role_capability() both raise if the
// caller isn't one (see the migration), so a non-primary landing on this
// screen by some other route sees the RPC's error rather than a blank
// matrix that looks like every capability happens to be off.
export function useRolePermissions(patientId: string | null) {
  const [matrix, setMatrix] = useState<RoleCapabilityMatrix | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    if (!patientId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const { data, error: rpcError } = await supabase.rpc('effective_role_capabilities', {
      p_patient_id: patientId,
    });
    if (rpcError) {
      setError(rpcError.message);
      setLoading(false);
      return;
    }
    const next = {} as RoleCapabilityMatrix;
    for (const row of (data ?? []) as EffectiveRow[]) {
      const capabilities = {} as Record<CapabilityKey, boolean>;
      for (const key of CAPABILITY_KEYS) capabilities[key] = row[key];
      next[row.role] = capabilities;
    }
    setMatrix(next);
    setLoading(false);
  }, [patientId]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  // Flips one cell. Optimistic — the toggle should feel instant — with a
  // rollback refetch if the write is rejected (stale role, network blip;
  // RLS itself will only ever reject a non-primary caller, who can't reach
  // this screen's toggles in the first place).
  const setCapability = useCallback(
    async (role: ConfigurableRole, capability: CapabilityKey, enabled: boolean) => {
      if (!patientId) return { error: 'Not ready yet' };
      setMatrix((prev) =>
        prev ? { ...prev, [role]: { ...prev[role], [capability]: enabled } } : prev
      );
      const { error: rpcError } = await supabase.rpc('set_role_capability', {
        p_patient_id: patientId,
        p_role: role,
        p_capability: capability,
        p_enabled: enabled,
      });
      if (rpcError) {
        await refetch();
        return { error: rpcError.message };
      }
      return { error: null };
    },
    [patientId, refetch]
  );

  return { matrix, roles: CONFIGURABLE_ROLES, loading, error, setCapability, refetch };
}
