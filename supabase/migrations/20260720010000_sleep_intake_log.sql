-- Sleep/nap tracking (Part B): a new intake_log type. Reuses intake_log
-- rather than a new table, the same way status_check
-- (20260714030000_intake_type_status_check.sql) piggybacks on it: existing
-- columns already cover the start time (timestamp), notes (detail), and
-- who/which patient (logged_by/patient_id) — the only genuinely new thing
-- a sleep session needs is an end time. No RLS changes: intake_log's
-- policies key off patient_id/logged_by/role, not type, so 'sleep' rows
-- are already covered by the existing intake_log_select_members /
-- intake_log_insert_carers / intake_log_update_carers /
-- intake_log_delete_carers policies.

alter type public.intake_type add value 'sleep';

-- Nullable: null means the sleep session is still in progress, the same
-- way shift.ended_at being null marks an open shift. "timestamp" (existing
-- column) holds the start time for every intake_log row, sleep included.
alter table public.intake_log
  add column end_time timestamptz;
