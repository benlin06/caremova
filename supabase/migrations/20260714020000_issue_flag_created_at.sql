-- issue_flag was created without a timestamp of when the flag was raised
-- (see the comment on ShiftActivityEntry in hooks/use-shift-screen.ts). The
-- new Logs history view needs a "when was this raised" timestamp for every
-- flag, so add one here rather than approximating from resolved_at.

alter table public.issue_flag
  add column created_at timestamptz not null default now();

create index issue_flag_patient_created_at_idx
  on public.issue_flag (patient_id, created_at desc);
