-- Expand create_patient(): the creator picks their own role, and the
-- emergency contact / primary doctor can be captured up front.
--
-- Before this, create_patient() hardcoded 'primary_caretaker' for whoever
-- called it. That's the right default but a wrong rule: the person who sets
-- a care team up is often not the person who runs it (an adult child
-- creating the patient so a hired caretaker can be primary, say), and the
-- only way to fix it afterwards was transfer_primary_caretaker() — which
-- needs a second member to exist first, so the creator had to invite someone
-- and then hand off. p_role defaults to 'primary_caretaker', so every
-- existing call site keeps its old behaviour.
--
-- NOTE for the client: a patient created with a non-primary p_role has no
-- primary_caretaker at all until one is invited. Per membership_insert_invite
-- (20260714000000_initial_schema.sql) only primary_caretaker and family_admin
-- can invite anyone, and family_admin can only invite 'family' — so a
-- creator who picks 'caretaker' or 'family' cannot grow the team from
-- inside the app. components/shift/create-patient-screen.tsx spells that
-- out at the point of choice rather than this function refusing the write.
--
-- The four contact columns already exist (20260723030000_patient_emergency_
-- contact.sql); they just had no way in at creation time, so a new patient's
-- emergency contact had to be added in a second pass through Edit Patient.
--
-- The old 4-arg signature is dropped rather than left in place: PostgREST
-- resolves overloads by the named arguments in the request body, and two
-- create_patient functions whose parameter names are a prefix of each
-- other's make a 4-arg call ambiguous (PGRST203).

drop function if exists public.create_patient(text, date, text, text);

create or replace function public.create_patient(
  p_name text,
  p_dob date default null,
  p_photo_url text default null,
  p_primary_conditions text default null,
  p_role public.membership_role default 'primary_caretaker',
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

  insert into public.patient_membership (patient_id, user_id, role, status, invited_by)
  values (v_patient.id, v_user_id, coalesce(p_role, 'primary_caretaker'), 'active', v_user_id);

  return v_patient;
end;
$$;

revoke execute on function public.create_patient(
  text, date, text, text, public.membership_role, text, text, text, text
) from public, anon;

grant execute on function public.create_patient(
  text, date, text, text, public.membership_role, text, text, text, text
) to authenticated;
