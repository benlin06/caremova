// The seven capabilities a primary_caretaker can configure per role, per
// patient — see supabase/migrations/20260813000000_patient_role_settings.sql
// for the schema, defaults and which RLS policies each one gates. This file
// is the single place the Permissions screen (and anything else that wants
// to talk about a capability by name) gets its label/description text from,
// so the UI's wording and the migration's own capability list can't drift
// apart from each other.

export type CapabilityKey =
  | 'can_log_care'
  | 'can_upload_documents'
  | 'can_view_documents'
  | 'can_view_audit_trail'
  | 'can_export_reports'
  | 'can_manage_flag_presets'
  | 'can_view_activity_log';

// The three roles a primary_caretaker can configure. primary_caretaker
// itself is deliberately excluded — its access is always full and is never
// read from patient_role_settings (see has_capability() in the migration).
export type ConfigurableRole = 'caretaker' | 'family_admin' | 'family';

export const CONFIGURABLE_ROLES: ConfigurableRole[] = ['caretaker', 'family_admin', 'family'];

export type CapabilityDef = {
  key: CapabilityKey;
  label: string;
  description: string;
  // Whether disabling this actually blocks the underlying write/read at the
  // database level, or only removes it from the UI. can_export_reports and
  // can_view_activity_log are UI-only: both just read tables (medication_log,
  // intake_log, issue_flag, handoff_note, shift) that must stay readable by
  // every active member for other screens (Today's Medications, This Shift
  // So Far), so there's no row-level rule that could hide them from a report
  // or the activity log without also breaking those other screens.
  enforcedAtDb: boolean;
};

export const CAPABILITIES: CapabilityDef[] = [
  {
    key: 'can_log_care',
    label: 'Log care',
    description: 'Start/end shifts, and log medications, intake, sleep, activities and check-ins.',
    enforcedAtDb: true,
  },
  {
    key: 'can_upload_documents',
    label: 'Upload documents',
    description: 'Attach discharge summaries, med lists and other files to the patient profile.',
    enforcedAtDb: true,
  },
  {
    key: 'can_view_documents',
    label: 'View documents',
    description: 'Open and download files already attached to the patient profile.',
    enforcedAtDb: true,
  },
  {
    key: 'can_view_audit_trail',
    label: 'View edit history',
    description: 'See who corrected what in the record, and what it said before.',
    enforcedAtDb: true,
  },
  {
    key: 'can_export_reports',
    label: 'Export reports',
    description: 'Generate and share or print a shift or day report.',
    enforcedAtDb: false,
  },
  {
    key: 'can_manage_flag_presets',
    label: 'Manage flag presets',
    description: 'Add, edit and remove the quick-tap flag presets offered in Check In.',
    enforcedAtDb: true,
  },
  {
    key: 'can_view_activity_log',
    label: 'View activity log',
    description: "See the patient's full logged history on the Patient tab.",
    enforcedAtDb: false,
  },
];

export const CAPABILITY_KEYS: CapabilityKey[] = CAPABILITIES.map((c) => c.key);
