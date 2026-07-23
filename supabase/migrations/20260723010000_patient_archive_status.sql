-- "Delete Patient" was a real `delete from patient`, cascading (via plain FK
-- `on delete cascade`) to every medication, log, shift, message, and
-- handoff note tied to that patient — permanent and unrecoverable, with no
-- safeguard against an angry or mistaken primary_caretaker wiping a
-- patient's entire history out from under the rest of the family. Replace
-- that with an archive flag: "Delete Patient" now sets patient.status to
-- 'archived' instead of deleting the row, so the data survives for anyone
-- who was on the care team.
create type public.patient_status as enum ('active', 'archived');

alter table public.patient add column status public.patient_status not null default 'active';

-- The delete policy is dropped entirely rather than left unused: the point
-- of this migration is that a patient can no longer be permanently deleted
-- through the API, not just that the app stopped asking for it. Read access
-- for archived patients is intentionally unchanged (patient_select_members
-- already applies regardless of patient.status) — that's what keeps a
-- patient's history readable by anyone who was on the care team at the time
-- of archiving, since archiving does not touch patient_membership at all.
drop policy "patient_delete_primary" on public.patient;
