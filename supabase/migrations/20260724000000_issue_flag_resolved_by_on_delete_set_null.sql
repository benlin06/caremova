-- issue_flag.resolved_by was the other reference called out as
-- "deliberately out of scope" in 20260714050000_user_reference_on_delete_set_null.sql,
-- alongside shift.caretaker_id — but only shift.caretaker_id got a
-- follow-up fix (20260723000000_shift_caretaker_on_delete_set_null.sql).
-- resolved_by was missed, so it's still the default ON DELETE NO ACTION:
-- deleting a user who has ever resolved a flag still fails with "Database
-- error deleting user" (or the Studio UI's unhelpful "Failed to delete
-- user: {}" / "Failed to fetch"), the same failure mode the other
-- migration fixed for raised_by on the very same table. resolved_by is
-- already nullable (no NOT NULL to relax, unlike raised_by/logged_by/
-- sender_id/author_id), so this only needs the constraint re-pointed.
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
    and tc.table_name = 'issue_flag'
    and tc.constraint_type = 'FOREIGN KEY'
    and kcu.column_name = 'resolved_by';

  if cname is null then
    raise exception 'No foreign key found on issue_flag.resolved_by — aborting';
  end if;

  execute format('alter table public.issue_flag drop constraint %I', cname);
  execute
    'alter table public.issue_flag add constraint issue_flag_resolved_by_fkey '
    'foreign key (resolved_by) references public."user" (id) on delete set null';
end $$;
