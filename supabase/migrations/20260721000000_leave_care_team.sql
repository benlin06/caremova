-- Lets a non-primary_caretaker member remove themselves from a patient's
-- care team. Mirrors accept_invite()/decline_invite(): funneled through a
-- narrow RPC rather than a general "delete your own row" policy, because a
-- primary_caretaker must never be able to leave (that would orphan the
-- patient with no primary caretaker) and that rule is business logic, not
-- something a row-level policy on patient_membership can express on its own.
create or replace function public.leave_care_team(p_patient_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.membership_role;
begin
  v_role := public.my_role(p_patient_id);

  if v_role is null then
    raise exception 'Not an active member of this care team';
  end if;

  if v_role = 'primary_caretaker' then
    raise exception 'A primary caretaker can''t leave the care team';
  end if;

  update public.patient_membership
  set status = 'revoked'
  where patient_id = p_patient_id
    and user_id = public.current_user_id()
    and status = 'active';
end;
$$;

revoke execute on function public.leave_care_team(uuid) from public, anon;
grant execute on function public.leave_care_team(uuid) to authenticated;
