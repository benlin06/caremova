-- shift.caretaker_id was explicitly left out of
-- 20260714050000_user_reference_on_delete_set_null.sql ("deliberately out of
-- scope"), so it's still the default ON DELETE NO ACTION + NOT NULL. That
-- blocks deleting any user who has ever logged a shift, the same failure
-- that migration fixed for medication_log/intake_log/issue_flag/message/
-- handoff_note. Bring shift.caretaker_id in line with that pattern: keep the
-- historical shift row and just clear who worked it.
--
-- App code already renders a missing actor as "Unknown" via actorName() in
-- hooks/use-activity-log.ts for the same on-delete-set-null columns, and
-- shift's own caretaker join (hooks/use-shift-screen.ts) degrades the same
-- way when the joined user row is absent.

alter table public.shift alter column caretaker_id drop not null;

do $$
declare
  cname text;
begin
  select tc.constraint_name into cname
  from information_schema.table_constraints tc
  join information_schema.key_column_usage kcu
    on kcu.constraint_name = tc.constraint_name
   and kcu.table_schema = tc.table_schema
  where tc.table_schema = 'public'
    and tc.table_name = 'shift'
    and tc.constraint_type = 'FOREIGN KEY'
    and kcu.column_name = 'caretaker_id';

  if cname is null then
    raise exception 'No foreign key found on shift.caretaker_id — aborting';
  end if;

  execute format('alter table public.shift drop constraint %I', cname);
  execute
    'alter table public.shift add constraint shift_caretaker_id_fkey '
    'foreign key (caretaker_id) references public."user" (id) on delete set null';
end $$;
