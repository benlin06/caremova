-- Bugfix found via live verification of Part A: the invite-acceptance
-- screen (components/patient/invite-accept-list.tsx, driven by
-- hooks/use-my-invites.ts) showed "Unknown" for both the patient name and
-- the inviter's name instead of the real values.
--
-- Root cause: useMyInvites joins patient:patient_id(name) and
-- inviter:invited_by(name) onto the invitee's own pending
-- patient_membership row. But at that point the invitee is only PENDING,
-- not active, so:
--   - patient_select_members (20260714000000_initial_schema.sql) requires
--     is_active_member(id), which is false for a pending invitee, so the
--     patient join returns null.
--   - user_select (as amended by
--     20260720000000_invite_lookup_and_pending_visibility.sql) lets an
--     INVITER see an INVITEE's row via can_manage_invite(), but has no
--     path for the reverse direction — an INVITEE reading their INVITER's
--     row — so that join returns null too.
-- Both failures are silent (a blocked join just yields null, not an
-- error), which is exactly why this shipped without an obvious error and
-- had to be caught by actually looking at the rendered screen.

-- Lets a pending invitee read the patient record their invite points to,
-- scoped tightly to patients they have a pending (not yet accepted)
-- invite for — additive alongside patient_select_members, doesn't touch
-- visibility for anyone else.
create policy "patient_select_pending_invitee" on public.patient
for select to authenticated
using (
  exists (
    select 1
    from public.patient_membership pm
    where pm.patient_id = patient.id
      and pm.user_id = public.current_user_id()
      and pm.status = 'pending'
  )
);

-- Mirror of can_manage_invite() for the other direction: true if the
-- caller has a pending invite that was sent by p_user_id.
create or replace function public.is_my_inviter(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.patient_membership pm
    where pm.invited_by = p_user_id
      and pm.user_id = public.current_user_id()
      and pm.status = 'pending'
  );
$$;

revoke execute on function public.is_my_inviter(uuid) from public, anon;
grant execute on function public.is_my_inviter(uuid) to authenticated;

drop policy "user_select" on public."user";

create policy "user_select" on public."user"
for select to authenticated
using (
  auth_id = (select auth.uid())
  or public.shares_patient_with(id)
  or public.can_manage_invite(id)
  or public.is_my_inviter(id)
);
