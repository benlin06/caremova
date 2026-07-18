-- Every FK below records *who performed an action* (not what the row is
-- about — that's patient_id, which already cascades), but was left at the
-- default ON DELETE NO ACTION. That's why deleting a test user from the
-- Supabase dashboard fails with "Database error deleting user" for any
-- account with log history: Postgres refuses the delete rather than orphan
-- the reference. Re-pointing these at ON DELETE SET NULL keeps the
-- historical row and just clears who did it.
--
-- logged_by / raised_by / sender_id / author_id were NOT NULL, which is
-- incompatible with ON DELETE SET NULL (the user delete would fail the
-- NOT NULL check instead of nulling it), so those are relaxed to nullable
-- here too. App code already renders a missing actor as "Unknown" (see
-- actorName() in hooks/use-activity-log.ts), so this needs no app changes.
--
-- patient_membership.user_id is intentionally left alone — it already
-- cascades (a membership row without its user is meaningless) — this
-- migration only touches invited_by, a different column on that same
-- table recording who sent the invite.
--
-- Deliberately out of scope (per explicit instruction not to touch
-- anything beyond this list): shift.caretaker_id and issue_flag.resolved_by
-- are also NO-ACTION/NOT-NULL-ish references to public.user and will still
-- block deleting a user who started a shift or resolved a flag.

alter table public.intake_log alter column logged_by drop not null;
alter table public.issue_flag alter column raised_by drop not null;
alter table public.message alter column sender_id drop not null;
alter table public.handoff_note alter column author_id drop not null;

-- Re-point each FK at public.user with ON DELETE SET NULL. The existing
-- constraint's name is looked up rather than assumed, since the original
-- schema declared these as inline `references` (no explicit CONSTRAINT
-- name) and this shouldn't depend on guessing what Postgres auto-generated.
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
      ('patient_membership', 'invited_by')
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
