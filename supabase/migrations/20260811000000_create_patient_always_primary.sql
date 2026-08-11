-- Take the role choice back out of create_patient(): the creator is always
-- the new patient's primary_caretaker.
--
-- 20260810010000_create_patient_role_and_contacts.sql added p_role so the
-- person setting a care team up didn't have to be the person running it.
-- The intent was right; the mechanism was wrong. Picking 'caretaker',
-- 'family' or 'family_admin' at creation time produced a patient with *zero*
-- primary_caretakers, and every route out of that state is closed from
-- inside the app:
--
--   * membership_insert_invite (20260714000000_initial_schema.sql) lets only
--     a primary_caretaker invite a caretaker, so the creator can't grow the
--     team to a point where anyone could be promoted;
--   * transfer_primary_caretaker() (20260721010000) requires the *caller* to
--     already be the primary_caretaker, so nobody can promote themselves;
--   * patient writes, medication writes and flag presets are all
--     primary-only, so the patient record itself is frozen.
--
-- That's an orphaned care team with no in-app repair — a worse outcome than
-- the problem the parameter was solving. The invariant this migration
-- restores is simple and worth stating plainly: **every patient has exactly
-- one primary_caretaker from the moment it exists.**
--
-- Handing the team to someone else is still supported, but as a transfer
-- rather than an initial choice: create the patient, invite the person who
-- should run it, then transfer_primary_caretaker() to them. That path is
-- ordered so the team is never without a primary caretaker at any point,
-- and it's the flow the client now offers directly after creation (see
-- components/patient/patient-created-sheet.tsx).
--
-- p_role is dropped rather than kept-and-ignored: a parameter that silently
-- does nothing is worse documentation than no parameter. The 9-arg overload
-- is dropped first for the same PostgREST reason its predecessor was — two
-- create_patient functions whose argument names are a prefix of each
-- other's make an 8-arg call ambiguous (PGRST203).

drop function if exists public.create_patient(
  text, date, text, text, public.membership_role, text, text, text, text
);

create or replace function public.create_patient(
  p_name text,
  p_dob date default null,
  p_photo_url text default null,
  p_primary_conditions text default null,
  p_emergency_contact_name text default null,
  p_emergency_contact_phone text default null,
  p_primary_doctor_name text default null,
  p_primary_doctor_phone text default null
)
returns public.patient
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := public.current_user_id();
  v_patient public.patient;
begin
  if v_user_id is null then
    raise exception 'No profile found for the current user';
  end if;

  insert into public.patient (
    name,
    dob,
    photo_url,
    primary_conditions,
    emergency_contact_name,
    emergency_contact_phone,
    primary_doctor_name,
    primary_doctor_phone
  )
  values (
    p_name,
    p_dob,
    p_photo_url,
    p_primary_conditions,
    nullif(btrim(p_emergency_contact_name), ''),
    nullif(btrim(p_emergency_contact_phone), ''),
    nullif(btrim(p_primary_doctor_name), ''),
    nullif(btrim(p_primary_doctor_phone), '')
  )
  returning * into v_patient;

  -- Not parameterised, not defaulted: the role is a property of the act of
  -- creating a patient, not an option on it.
  insert into public.patient_membership (patient_id, user_id, role, status, invited_by)
  values (v_patient.id, v_user_id, 'primary_caretaker', 'active', v_user_id);

  return v_patient;
end;
$$;

revoke execute on function public.create_patient(
  text, date, text, text, text, text, text, text
) from public, anon;

grant execute on function public.create_patient(
  text, date, text, text, text, text, text, text
) to authenticated;

-- Repair for any team already orphaned by the window in which p_role
-- existed. Two passes, because "who should run this team" has an obvious
-- answer and a fallback:
--
--   1. the creator — create_patient() records them as having invited
--      themselves (invited_by = user_id), which nothing else produces;
--   2. failing that (the creator has since been revoked), the longest-
--      standing remaining active member, preferring one who already works
--      shifts.
--
-- Patients that already have an active primary_caretaker are untouched by
-- both. At most one row per patient qualifies for pass 1, so it can't mint
-- two primaries.
update public.patient_membership pm
set role = 'primary_caretaker'
where pm.status = 'active'
  and pm.user_id = pm.invited_by
  and not exists (
    select 1
    from public.patient_membership other
    where other.patient_id = pm.patient_id
      and other.status = 'active'
      and other.role = 'primary_caretaker'
  );

update public.patient_membership pm
set role = 'primary_caretaker'
where pm.id in (
  select distinct on (candidate.patient_id) candidate.id
  from public.patient_membership candidate
  where candidate.status = 'active'
    and not exists (
      select 1
      from public.patient_membership other
      where other.patient_id = candidate.patient_id
        and other.status = 'active'
        and other.role = 'primary_caretaker'
    )
  order by
    candidate.patient_id,
    (candidate.role = 'caretaker') desc,
    candidate.created_at
);
