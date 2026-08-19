import { useCallback, useEffect, useState } from 'react';

import { supabase } from '@/lib/supabase';

// The seven capabilities a primary_caretaker can toggle per role per patient
// — see supabase/migrations/20260813000000_patient_role_settings.sql for the
// full matrix and which of these are also enforced at the RLS level (all but
// can_export_reports and can_view_activity_log, which are UI-only — see that
// migration's header comment for why).
export type RoleCapabilities = {
  canLogCare: boolean;
  canUploadDocuments: boolean;
  canViewDocuments: boolean;
  canViewAuditTrail: boolean;
  canExportReports: boolean;
  canManageFlagPresets: boolean;
  canViewActivityLog: boolean;
};

// Every gate defaults open — matching my_capabilities()'s own defaults —
// so a still-loading screen doesn't flash controls closed and then open a
// moment later for the common case (nothing customized, capability on).
// Callers that need to distinguish "still loading" from "actually off"
// should check `loading` themselves, the same way useMyRole callers wait on
// its own loading flag before deciding what to render.
const OPEN_DEFAULTS: RoleCapabilities = {
  canLogCare: true,
  canUploadDocuments: true,
  canViewDocuments: true,
  canViewAuditTrail: true,
  canExportReports: true,
  canManageFlagPresets: true,
  canViewActivityLog: true,
};

type CapabilitiesRow = {
  can_log_care: boolean;
  can_upload_documents: boolean;
  can_view_documents: boolean;
  can_view_audit_trail: boolean;
  can_export_reports: boolean;
  can_manage_flag_presets: boolean;
  can_view_activity_log: boolean;
};

function toCapabilities(row: CapabilitiesRow): RoleCapabilities {
  return {
    canLogCare: row.can_log_care,
    canUploadDocuments: row.can_upload_documents,
    canViewDocuments: row.can_view_documents,
    canViewAuditTrail: row.can_view_audit_trail,
    canExportReports: row.can_export_reports,
    canManageFlagPresets: row.can_manage_flag_presets,
    canViewActivityLog: row.can_view_activity_log,
  };
}

// Thin wrapper around the my_capabilities() SQL helper — the caller's own
// effective permissions on this patient, merging any per-role customization
// with the built-in defaults server-side so the client never has to
// reimplement that matrix. primary_caretaker always gets every capability
// (the RPC hardcodes that before it even looks at the table).
export function useMyCapabilities(patientId: string | null) {
  const [capabilities, setCapabilities] = useState<RoleCapabilities>(OPEN_DEFAULTS);
  const [loading, setLoading] = useState(true);

  const refetch = useCallback(async () => {
    if (!patientId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data } = await supabase.rpc('my_capabilities', { p_patient_id: patientId }).maybeSingle();
    setCapabilities(data ? toCapabilities(data as CapabilitiesRow) : OPEN_DEFAULTS);
    setLoading(false);
  }, [patientId]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  return { capabilities, loading, refetch };
}
