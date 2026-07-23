-- Adds date of birth to the caretaking-relevant profile fields on
-- public."user" (Account settings expansion). `phone` already exists
-- (20260714000000_initial_schema.sql) — this only adds what's missing.
-- No RLS change needed: user_update_self already permits the owner to
-- update any column on their own row.
alter table public."user" add column dob date;

-- public."user".email is a denormalized copy of auth.users.email (set once
-- at signup by handle_new_user). Account settings now lets a user change
-- their email via supabase.auth.updateUser({ email }), which — under
-- Supabase's default "secure email change" — only updates auth.users.email
-- once the user confirms via the link sent to the new address, entirely
-- outside any client code path. Without this trigger, public."user".email
-- would silently go stale the moment that confirmation completes.
create or replace function public.handle_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public."user" set email = new.email where auth_id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_email_updated
after update of email on auth.users
for each row
when (old.email is distinct from new.email)
execute function public.handle_user_email_change();
