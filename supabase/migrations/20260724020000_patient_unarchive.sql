-- "Unarchive" (undo a mistaken archive) needs to know who archived a patient
-- so it can be restricted to that specific caretaker, not just "whoever is
-- primary_caretaker right now" — the role can move on via
-- transfer_primary_caretaker() after the archive happened, and the point of
-- this feature is "the person who made the mistake can undo it", not
-- "whoever currently holds the role can reach into the past".
alter table public.patient
  add column archived_by uuid references public."user" (id) on delete set null;

-- Restoring is funneled through an RPC rather than a plain UPDATE for the
-- same reason transfer_primary_caretaker() is: "only the original archiver"
-- is a business rule patient_update_primary (which only checks *current*
-- role) can't express on its own. security definer so it can read/write the
-- row regardless of the caller's RLS-visible role — patient_select_members /
-- patient_update_primary are irrelevant here since the archiving
-- caretaker's role may have since changed.
create or replace function public.unarchive_patient(p_patient_id uuid)
returns public.patient
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller_id uuid := public.current_user_id();
  v_patient public.patient;
begin
  if v_caller_id is null then
    raise exception 'No profile found for the current user';
  end if;

  select * into v_patient from public.patient where id = p_patient_id for update;

  if not found then
    raise exception 'Patient not found';
  end if;

  if v_patient.status <> 'archived' then
    raise exception 'Patient is not archived';
  end if;

  if v_patient.archived_by is distinct from v_caller_id then
    raise exception 'Only the caretaker who archived this patient can restore it';
  end if;

  update public.patient
  set status = 'active', archived_by = null
  where id = p_patient_id
  returning * into v_patient;

  return v_patient;
end;
$$;

revoke execute on function public.unarchive_patient(uuid) from public, anon;
grant execute on function public.unarchive_patient(uuid) to authenticated;
