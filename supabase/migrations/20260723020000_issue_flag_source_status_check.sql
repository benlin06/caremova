-- A Concerning/Urgent check-in creates two rows: an intake_log row
-- (type = 'status_check') and a separate issue_flag row raised at the same
-- time (see CheckInSheet's onConfirm handler in
-- components/shift/shift-control.tsx). Until now the Activity Log had no way
-- to know these two rows came from the same check-in, so it rendered them as
-- two unrelated entries. This column links the flag back to the check-in
-- that raised it, so useActivityLog can merge them into a single entry.
--
-- on delete set null (not cascade): deleting the check-in that raised a flag
-- (e.g. via the Activity Log's undo-delete) shouldn't take the flag itself
-- down with it — the flag is still a real, independently-actionable record.
alter table public.issue_flag
  add column source_status_check_id uuid references public.intake_log (id) on delete set null;

create index issue_flag_source_status_check_id_idx on public.issue_flag (source_status_check_id);
