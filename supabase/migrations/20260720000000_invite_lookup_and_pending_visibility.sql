-- Invite flow (Part A): lets a primary_caretaker/family_admin invite an
-- existing user by email through the app instead of manual SQL.
--
-- Design decision — existing-users-only invites:
-- patient_membership.user_id is NOT NULL and every RLS policy on the table
-- keys off it (my_role(), is_active_member(), membership_select's own-row
-- check). Supporting "invite someone who hasn't signed up yet" the general
-- way would mean making user_id nullable, adding an invited_email column,
-- a partial unique index to dedupe pending email invites, and reworking
-- every policy above to also match on invited_email — a wide, riskier
-- change touching a table five other policies already depend on.
-- Restricting invites to existing accounts only needs one lookup RPC and
-- zero rewrites of existing policies, so that's what this migration does.
-- When the lookup comes back empty, the app shows an inline "this person
-- needs to sign up first" message (see components/patient/invite-sheet.tsx)
-- instead of creating the row.

-- Given an email, returns the matching public.user id, or null if no
-- account exists yet. Security definer because the caller generally can't
-- read an arbitrary user row (user_select only allows your own row or
-- someone you actively share a patient with) — this leaks only the id,
-- gated behind having invite authority over the specific patient being
-- invited to (same authority membership_insert_invite already requires),
-- not just any authenticated caller.
create or replace function public.lookup_user_id_by_email(p_patient_id uuid, p_email text)
returns uuid
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_found uuid;
begin
  if not (
    public.my_role(p_patient_id) = 'primary_caretaker'
    or public.my_role(p_patient_id) = 'family_admin'
  ) then
    raise exception 'Not authorized to invite members for this patient';
  end if;

  select id into v_found
  from public."user"
  where lower(email) = lower(trim(p_email));

  return v_found;
end;
$$;

revoke execute on function public.lookup_user_id_by_email(uuid, text) from public, anon;
grant execute on function public.lookup_user_id_by_email(uuid, text) to authenticated;

-- True if the caller has invite authority (per membership_insert_invite's
-- own rule) over a pending invite addressed to p_user_id. Lets an inviter
-- read the invitee's name/email for the Pending Invites list even though
-- the invitee isn't yet an active member — user_select's normal
-- shares_patient_with() check only covers active-active pairs, and a
-- pending invitee is by definition not active yet.
create or replace function public.can_manage_invite(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.patient_membership pm
    where pm.user_id = p_user_id
      and pm.status = 'pending'
      and (
        public.my_role(pm.patient_id) = 'primary_caretaker'
        or (public.my_role(pm.patient_id) = 'family_admin' and pm.role = 'family')
      )
  );
$$;

revoke execute on function public.can_manage_invite(uuid) from public, anon;
grant execute on function public.can_manage_invite(uuid) to authenticated;

drop policy "user_select" on public."user";

create policy "user_select" on public."user"
for select to authenticated
using (
  auth_id = (select auth.uid())
  or public.shares_patient_with(id)
  or public.can_manage_invite(id)
);

-- Lets an invitee reject a pending invite addressed to them. Mirrors
-- accept_invite() and exists for the same reason: an UPDATE policy letting
-- invitees touch their own row couldn't stop them from also changing their
-- assigned role, so both transitions are funneled through narrow RPCs
-- instead of a general-purpose policy.
create or replace function public.decline_invite(p_membership_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.patient_membership
  set status = 'revoked'
  where id = p_membership_id
    and user_id = public.current_user_id()
    and status = 'pending';

  if not found then
    raise exception 'No pending invite with that id for the current user';
  end if;
end;
$$;

revoke execute on function public.decline_invite(uuid) from public, anon;
grant execute on function public.decline_invite(uuid) to authenticated;

-- Note on canceling an outstanding invite (Part A #3): no new policy is
-- needed. membership_update already lets a primary_caretaker (any row) or
-- family_admin (role = 'family' rows) update a membership row for their
-- patient, and membership_status already has a 'revoked' value — cancel is
-- just `update patient_membership set status = 'revoked' where id = ...`,
-- covered by the existing policy from 20260714000000_initial_schema.sql.
