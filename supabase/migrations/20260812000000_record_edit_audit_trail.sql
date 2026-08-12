-- Audit trail: a chronological, patient-scoped record of every after-the-fact
-- correction to a patient's record.
--
-- Why a new table at all. The app already lets people go back and change
-- things — a medication log's status or time (LogEntryDetailSheet), a shift's
-- end time (ShiftCorrectionSheet), the patient's emergency contact or doctor
-- (EditPatientSheet), a flag's wording, an activity-log row deleted outright
-- with a 5-second undo. Every one of those is an UPDATE or DELETE in place:
-- the old value is gone the moment it lands. None of the affected tables has
-- an updated_at, none records who made the change (administered_by /
-- logged_by / raised_by name whoever did the *care*, not whoever edited the
-- row afterwards), and created_at only ever tells you when the row first
-- appeared. So "what did this say before, and who changed it" is not
-- recoverable from the existing schema for any of them — no arrangement of
-- extra columns on those tables would recover it either, since a single
-- updated_at/updated_by pair keeps only the most recent edit and still throws
-- the previous value away.
--
-- Hence one append-only table plus triggers, rather than per-table columns:
--
--   * A trigger captures the change no matter which code path made it — the
--     app today, a hook added tomorrow, or a hand-run UPDATE in the SQL
--     editor. A client that has to remember to write its own audit row is a
--     client that will eventually forget.
--   * before/after come from OLD and NEW, which only the database has.
--   * The trail survives the row it describes: deleting a medication log
--     leaves the record of who deleted it and what it said.
--
-- Deliberately not covered: INSERTs. This is a trail of corrections, and the
-- entry that says "this was logged" is the logged row itself, which the
-- Activity Log already shows with its author and time. Recording every insert
-- here would double the size of the trail and bury the edits inside it.

-- ---------------------------------------------------------------------------
-- Table
-- ---------------------------------------------------------------------------

create table public.record_edit (
  id         uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patient (id) on delete cascade,
  -- The table the edited row lives in, as written by tg_table_name. Not an
  -- enum: adding a trigger to another table shouldn't need a type change,
  -- and an unrecognised value renders as itself in the UI rather than
  -- breaking the screen.
  entity     text not null,
  -- The edited row's own id. Intentionally NOT a foreign key — the row is
  -- often gone (that's what action = 'delete' means), and a dangling id is
  -- exactly what has to be preserved here.
  record_id  uuid not null,
  action     text not null check (action in ('update', 'delete')),
  -- Enough of the subject to recognise it in a list once the row it points
  -- at may no longer exist: the medication's name, the activity's name, the
  -- member's name. Resolved at write time by record_edit_label() below,
  -- because after the fact there may be nothing left to join to.
  label      text,
  -- [{"field": "status", "before": "missed", "after": "given"}, ...] — one
  -- element per column that actually changed, values as jsonb so a null
  -- ("was empty") is distinguishable from the string "null".
  changes    jsonb not null,
  -- Who made the edit, which is a different question from who did the care.
  -- Null when the change came from outside a user session (a migration, a
  -- hand-run statement in the SQL editor) — the UI says "Unknown" for those
  -- rather than pretending.
  edited_by  uuid references public."user" (id) on delete set null,
  edited_at  timestamptz not null default now()
);

-- Every read is "this patient's edits, newest first".
create index record_edit_patient_edited_at_idx
  on public.record_edit (patient_id, edited_at desc);

alter table public.record_edit enable row level security;

-- Read: any active member, any role. An audit trail that only the person
-- being audited can see is not an audit trail — a family member's whole
-- reason for wanting one is to see that the record they were shown last week
-- is the record that's there today.
create policy "record_edit_select_members" on public.record_edit
for select to authenticated
using (public.is_active_member(patient_id));

-- No insert/update/delete policies, by design: the only writer is the
-- trigger below, which is security definer and owned by the migration role,
-- so it bypasses RLS. The revoke is belt-and-braces on top of that — Supabase
-- grants all privileges on new public tables to anon/authenticated by
-- default, and a trail anyone can rewrite is worth nothing.
revoke insert, update, delete on public.record_edit from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Label resolution
-- ---------------------------------------------------------------------------

-- A short human name for the edited row, resolved from the row as it was
-- *before* the edit (so a deleted medication log still says which medication
-- it was). Takes the row as jsonb rather than being written once per table,
-- which keeps the capture trigger generic.
create or replace function public.record_edit_label(p_entity text, p_row jsonb)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_label text;
begin
  if p_entity = 'medication_log' then
    select m.name into v_label
    from public.medication m
    where m.id = (p_row ->> 'medication_id')::uuid;
    return coalesce(v_label, 'Medication');

  elsif p_entity = 'medication' then
    return p_row ->> 'name';

  elsif p_entity = 'intake_log' then
    -- An activity's name lives in `amount` (see 20260729000000); for every
    -- other intake type the type itself is the most recognisable label.
    if p_row ->> 'type' = 'activity' then
      return coalesce(nullif(p_row ->> 'amount', ''), 'Activity');
    end if;
    return p_row ->> 'type';

  elsif p_entity = 'issue_flag' then
    return left(coalesce(p_row ->> 'description', 'Flag'), 80);

  elsif p_entity = 'shift' or p_entity = 'scheduled_shift' then
    select u.name into v_label
    from public."user" u
    where u.id = (p_row ->> 'caretaker_id')::uuid;
    return coalesce(v_label, 'Open slot');

  elsif p_entity = 'handoff_note' then
    return 'Handoff note';

  elsif p_entity = 'patient_membership' then
    select u.name into v_label
    from public."user" u
    where u.id = (p_row ->> 'user_id')::uuid;
    return coalesce(v_label, 'Member');

  elsif p_entity = 'patient_document' then
    return p_row ->> 'name';

  elsif p_entity = 'patient' then
    return p_row ->> 'name';
  end if;

  return null;
end;
$$;

revoke execute on function public.record_edit_label(text, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Capture trigger
-- ---------------------------------------------------------------------------

-- One generic AFTER trigger function for every tracked table.
--
--   tg_argv[0]  comma-separated columns to watch. Anything not listed is
--               invisible to the trail — that's how workflow churn (a
--               message's read_by, say) stays out of a screen meant for
--               corrections.
--   tg_argv[1]  the column holding the patient id. Defaults to patient_id;
--               public.patient itself passes 'id'.
create or replace function public.record_edit_capture()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tracked        text[] := string_to_array(tg_argv[0], ',');
  v_patient_column text   := coalesce(tg_argv[1], 'patient_id');
  v_old            jsonb  := to_jsonb(old);
  v_new            jsonb  := case when tg_op = 'DELETE' then null else to_jsonb(new) end;
  v_patient_id     uuid;
  v_changes        jsonb  := '[]'::jsonb;
  v_column         text;
  v_before         jsonb;
  v_after          jsonb;
begin
  v_patient_id := nullif(v_old ->> v_patient_column, '')::uuid;
  if v_patient_id is null then
    return null;
  end if;

  -- Archiving a patient is an update and is worth recording; *deleting* one
  -- cascades through every table below, and each of those cascade-deletes
  -- would otherwise try to insert an audit row pointing at a patient that no
  -- longer exists (a foreign key violation that would abort the delete). The
  -- trail for a deleted patient goes with the patient, which is the only
  -- coherent outcome once the patient row itself is gone.
  if not exists (select 1 from public.patient p where p.id = v_patient_id) then
    return null;
  end if;

  foreach v_column in array v_tracked loop
    v_before := v_old -> v_column;
    if tg_op = 'DELETE' then
      -- A delete records what the row said, so the columns that were empty
      -- are left out rather than filling the entry with "null → null".
      if v_before is not null and jsonb_typeof(v_before) <> 'null' then
        v_changes := v_changes || jsonb_build_object('field', v_column, 'before', v_before, 'after', null);
      end if;
    else
      v_after := v_new -> v_column;
      if v_before is distinct from v_after then
        v_changes := v_changes || jsonb_build_object('field', v_column, 'before', v_before, 'after', v_after);
      end if;
    end if;
  end loop;

  -- An UPDATE that touched nothing tracked (or nothing at all — the app
  -- writes whole objects, so this is common) is not an edit worth a row.
  if jsonb_array_length(v_changes) = 0 then
    return null;
  end if;

  insert into public.record_edit (patient_id, entity, record_id, action, label, changes, edited_by)
  values (
    v_patient_id,
    tg_table_name,
    (v_old ->> 'id')::uuid,
    lower(tg_op),
    public.record_edit_label(tg_table_name, v_old),
    v_changes,
    public.current_user_id()
  );

  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------
--
-- Which columns each table exposes to the trail. The rule for inclusion is
-- "someone reading the record later could be misled by the change": values
-- that were reported as care (a dose's status and time, a check-in's notes,
-- a shift's hours) and the profile facts people act on in an emergency (the
-- contacts, the conditions). Bookkeeping columns — ids, created_at, the
-- read_by receipts on message — are left out on purpose.

drop trigger if exists record_edit_patient on public.patient;
create trigger record_edit_patient
after update on public.patient
for each row execute function public.record_edit_capture(
  'name,dob,sex,primary_conditions,photo_url,emergency_contact_name,emergency_contact_phone,primary_doctor_name,primary_doctor_phone,status',
  'id'
);

drop trigger if exists record_edit_medication on public.medication;
create trigger record_edit_medication
after update or delete on public.medication
for each row execute function public.record_edit_capture(
  'name,dosage,schedule,prescriber,active'
);

-- The status/time/notes corrections offered by LogEntryDetailSheet, plus the
-- Activity Log's delete-with-undo once its grace period lapses.
drop trigger if exists record_edit_medication_log on public.medication_log;
create trigger record_edit_medication_log
after update or delete on public.medication_log
for each row execute function public.record_edit_capture(
  'status,scheduled_time,administered_time,notes,administered_by'
);

-- Covers food/fluid, check-ins, sleep and activities — they all live here.
-- end_time is tracked even though closing out a session is ordinary workflow
-- rather than a correction: a nap's end time can also be *corrected*, and
-- there is no way to tell the two apart at the row level. The UI phrases a
-- null → value change as "set" rather than "changed from".
drop trigger if exists record_edit_intake_log on public.intake_log;
create trigger record_edit_intake_log
after update or delete on public.intake_log
for each row execute function public.record_edit_capture(
  'type,timestamp,end_time,amount,detail'
);

drop trigger if exists record_edit_issue_flag on public.issue_flag;
create trigger record_edit_issue_flag
after update or delete on public.issue_flag
for each row execute function public.record_edit_capture(
  'severity,description,status,resolved_by,resolved_at'
);

-- End-time corrections (ShiftCorrectionSheet) and any reassignment of whose
-- shift it was.
drop trigger if exists record_edit_shift on public.shift;
create trigger record_edit_shift
after update or delete on public.shift
for each row execute function public.record_edit_capture(
  'caretaker_id,started_at,ended_at'
);

-- Claim and release are ordinary calendar use, but they are also the answer
-- to "who was supposed to be here, and when did that change" — the question
-- an open slot at 3am produces. Tracked for that reason.
drop trigger if exists record_edit_scheduled_shift on public.scheduled_shift;
create trigger record_edit_scheduled_shift
after update or delete on public.scheduled_shift
for each row execute function public.record_edit_capture(
  'caretaker_id,starts_at,ends_at,note'
);

drop trigger if exists record_edit_handoff_note on public.handoff_note;
create trigger record_edit_handoff_note
after update or delete on public.handoff_note
for each row execute function public.record_edit_capture(
  'summary'
);

-- Role changes (including the two sides of a primary-caretaker transfer) and
-- removals from the care team.
drop trigger if exists record_edit_patient_membership on public.patient_membership;
create trigger record_edit_patient_membership
after update or delete on public.patient_membership
for each row execute function public.record_edit_capture(
  'role,status'
);

-- Documents are never updated in place, only added and removed; the removal
-- is the part that needs a record, since the file itself is unrecoverable.
drop trigger if exists record_edit_patient_document on public.patient_document;
create trigger record_edit_patient_document
after delete on public.patient_document
for each row execute function public.record_edit_capture(
  'name,mime_type,size_bytes'
);
