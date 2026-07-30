-- General activity logging (walks, physical therapy, outings): a new
-- intake_log type, following the same reuse pattern as 'sleep'
-- (20260720010000_sleep_intake_log.sql) and 'status_check'
-- (20260714030000_intake_type_status_check.sql).
--
-- Unlike sleep, this needs no new columns at all — every field an activity
-- carries already has a home on intake_log:
--   timestamp -> start time
--   end_time  -> end time, null while the activity is still in progress
--                (added by the sleep migration; same "started, not yet
--                ended" semantics)
--   amount    -> the free-form activity name ("Walk", "Physical therapy"),
--                the same slot status_check uses for its Good/Fair/... label
--                and food/fluid use for all/most/some/none
--   detail    -> optional notes
--
-- No RLS changes: intake_log's policies key off patient_id/logged_by/role,
-- not type, so 'activity' rows are already covered by the existing
-- intake_log_select_members / intake_log_insert_carers /
-- intake_log_update_carers / intake_log_delete_carers policies.
--
-- A check constraint requiring amount (the name) on activity rows would be
-- nice, but Postgres rejects using a newly-added enum value in the same
-- transaction that adds it, and this file runs as one statement batch. The
-- name is required client-side instead — the same way status_check's label
-- is.

alter type public.intake_type add value 'activity';

-- Backs both the "activities in progress" lookup on the Shift screen
-- (patient_id + type, end_time is null) and the quick-select suggestions
-- built from a patient's previously used activity names, which scan the
-- same rows newest-first.
create index if not exists intake_log_patient_type_timestamp_idx
  on public.intake_log (patient_id, type, timestamp desc);
