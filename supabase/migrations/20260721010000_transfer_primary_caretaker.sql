-- Lets the current primary_caretaker hand off that role to another active
-- member of the care team. Funneled through an RPC (not a plain update)
-- because "exactly one primary_caretaker per patient" and "the outgoing
-- primary_caretaker must land somewhere sane, not vanish" are business
-- rules that a row-level policy on patient_membership can't express on its
-- own — mirrors leave_care_team()'s reasoning.
--
-- Takes a membership id (not a raw user_id) for the same reason
-- accept_invite() does: the caller already has the target's
-- patient_membership.id from the roster it can already read, so there's no
-- need to expose user_id as a first-class handle.
create or replace function public.transfer_primary_caretaker(
  p_patient_id uuid,
  p_new_membership_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller_id uuid := public.current_user_id();
  v_target_patient_id uuid;
  v_target_status public.membership_status;
  v_target_user_id uuid;
begin
  if v_caller_id is null then
    raise exception 'No profile found for the current user';
  end if;

  if public.my_role(p_patient_id) is distinct from 'primary_caretaker' then
    raise exception 'Only the primary caretaker can transfer this role';
  end if;

  select patient_id, status, user_id
    into v_target_patient_id, v_target_status, v_target_user_id
  from public.patient_membership
  where id = p_new_membership_id
  for update;

  if v_target_patient_id is null or v_target_patient_id <> p_patient_id or v_target_status <> 'active' then
    raise exception 'Target is not an active member of this care team';
  end if;

  if v_target_user_id = v_caller_id then
    raise exception 'That member is already the primary caretaker';
  end if;

  update public.patient_membership
  set role = 'caretaker'
  where patient_id = p_patient_id
    and user_id = v_caller_id
    and status = 'active';

  update public.patient_membership
  set role = 'primary_caretaker'
  where id = p_new_membership_id;
end;
$$;

revoke execute on function public.transfer_primary_caretaker(uuid, uuid) from public, anon;
grant execute on function public.transfer_primary_caretaker(uuid, uuid) to authenticated;
