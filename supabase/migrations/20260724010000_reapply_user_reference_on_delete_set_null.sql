-- Postgres logs from a live delete attempt showed intake_log_logged_by_fkey
-- and handoff_note_author_id_fkey still blocking user deletion with the
-- default ON DELETE NO ACTION — despite 20260714050000_user_reference_on_delete_set_null.sql
-- already existing in this repo and appearing to fix exactly those columns.
-- The constraint name it recreates (`{table}_{column}_fkey`) is *also*
-- Postgres's default auto-generated name for the original unnamed FK, so a
-- constraint named intake_log_logged_by_fkey is consistent with either
-- "never migrated" or "migrated correctly" — the name alone doesn't prove
-- which. Given two of that migration's six columns turned out to still be
-- broken, there's no real basis to trust the other four
-- (medication_log.administered_by, issue_flag.raised_by, message.sender_id,
-- patient_membership.invited_by) or shift.caretaker_id (fixed in a later,
-- equally unverified migration) actually landed either — silence on those
-- so far may just mean no test account has exercised them yet, not that
-- they're fixed.
--
-- This re-applies ON DELETE SET NULL (and DROP NOT NULL where the column
-- was originally NOT NULL) across the full set unconditionally. Both
-- operations are idempotent — DROP NOT NULL on an already-nullable column
-- is a no-op, and the dynamic lookup-by-column (not by assumed constraint
-- name) finds and replaces whatever FK currently exists — so this is safe
-- to run whether the earlier migrations actually took effect or not.

alter table public.medication_log alter column administered_by drop not null;
alter table public.intake_log alter column logged_by drop not null;
alter table public.issue_flag alter column raised_by drop not null;
alter table public.message alter column sender_id drop not null;
alter table public.handoff_note alter column author_id drop not null;
alter table public.shift alter column caretaker_id drop not null;
-- patient_membership.invited_by and issue_flag.resolved_by were already
-- nullable from their original create table statements.

do $$
declare
  fk record;
  cname text;
begin
  for fk in
    select * from (values
      ('medication_log', 'administered_by'),
      ('intake_log', 'logged_by'),
      ('issue_flag', 'raised_by'),
      ('message', 'sender_id'),
      ('handoff_note', 'author_id'),
      ('patient_membership', 'invited_by'),
      ('shift', 'caretaker_id'),
      ('issue_flag', 'resolved_by')
    ) as t(tbl, col)
  loop
    select tc.constraint_name into cname
    from information_schema.table_constraints tc
    join information_schema.key_column_usage kcu
      on kcu.constraint_name = tc.constraint_name
     and kcu.table_schema = tc.table_schema
    where tc.table_schema = 'public'
      and tc.table_name = fk.tbl
      and tc.constraint_type = 'FOREIGN KEY'
      and kcu.column_name = fk.col;

    if cname is null then
      raise exception 'No foreign key found on %.% — aborting', fk.tbl, fk.col;
    end if;

    execute format('alter table public.%I drop constraint %I', fk.tbl, cname);
    execute format(
      'alter table public.%I add constraint %I foreign key (%I) references public."user" (id) on delete set null',
      fk.tbl, fk.tbl || '_' || fk.col || '_fkey', fk.col
    );
  end loop;
end $$;
