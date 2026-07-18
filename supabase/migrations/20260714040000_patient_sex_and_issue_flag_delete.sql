-- Two independent additions bundled in one migration:
--
-- 1. patient.sex — a new editable field on the patient profile, displayed
--    compactly alongside a computed age (e.g. "70, M"). Kept as free text
--    rather than an enum so the UI can offer Male/Female/Other without a
--    schema change if more values are needed later.
--
-- 2. issue_flag delete policy — the initial schema gave issue_flag select/
--    insert/update policies for primary_caretaker + caretaker but no delete
--    policy, unlike medication_log and intake_log which have all four. The
--    Activity Log's new delete-with-undo feature needs to delete flag rows
--    too, so this adds the missing policy using the same role pattern as
--    the existing issue_flag_update_carers policy.

alter table public.patient
  add column sex text;

create policy "issue_flag_delete_carers" on public.issue_flag
for delete to authenticated
using (public.my_role(patient_id) in ('primary_caretaker', 'caretaker'));
