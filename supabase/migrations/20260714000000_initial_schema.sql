-- CareThread initial schema
-- Tables, enums, RLS policies, auth trigger, and helper RPCs.
--
-- Role permission matrix (enforced entirely via RLS):
--   primary_caretaker: full read/write on everything for their patient,
--                      can invite/remove any role
--   caretaker:         read everything, write to medication_log / intake_log /
--                      issue_flag / handoff_note, cannot invite/remove members
--   family:            read-only on everything, can send messages
--   family_admin:      same as family, plus can invite/remove family members only

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------

create type public.membership_role as enum (
  'primary_caretaker',
  'caretaker',
  'family',
  'family_admin'
);

create type public.membership_status as enum ('pending', 'active', 'revoked');

create type public.medication_log_status as enum ('given', 'missed', 'refused');

create type public.intake_type as enum ('food', 'fluid', 'last_known_well');

create type public.issue_severity as enum ('low', 'med', 'high');

create type public.issue_status as enum ('open', 'resolved');

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

-- "user" is a reserved word in SQL, so it is always double-quoted below.
-- Client code is unaffected: supabase.from('user') works as-is.
create table public."user" (
  id         uuid primary key default gen_random_uuid(),
  name       text not null default '',
  email      text not null unique,
  phone      text,
  auth_id    uuid not null unique references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.patient (
  id                 uuid primary key default gen_random_uuid(),
  name               text not null,
  dob                date,
  photo_url          text,
  primary_conditions text,
  created_at         timestamptz not null default now()
);

create table public.patient_membership (
  id         uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patient (id) on delete cascade,
  user_id    uuid not null references public."user" (id) on delete cascade,
  role       public.membership_role not null,
  invited_by uuid references public."user" (id),
  status     public.membership_status not null default 'pending',
  created_at timestamptz not null default now(),
  unique (patient_id, user_id)
);

create table public.shift (
  id           uuid primary key default gen_random_uuid(),
  patient_id   uuid not null references public.patient (id) on delete cascade,
  caretaker_id uuid not null references public."user" (id),
  started_at   timestamptz not null default now(),
  ended_at     timestamptz
);

create table public.handoff_note (
  id         uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patient (id) on delete cascade,
  shift_id   uuid references public.shift (id) on delete set null,
  author_id  uuid not null references public."user" (id),
  summary    text not null,
  flags      jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table public.medication (
  id         uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patient (id) on delete cascade,
  name       text not null,
  dosage     text,
  schedule   jsonb,
  prescriber text,
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.medication_log (
  id                uuid primary key default gen_random_uuid(),
  medication_id     uuid not null references public.medication (id) on delete cascade,
  patient_id        uuid not null references public.patient (id) on delete cascade,
  administered_by   uuid references public."user" (id),
  scheduled_time    timestamptz,
  administered_time timestamptz,
  status            public.medication_log_status not null,
  notes             text
);

create table public.intake_log (
  id         uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patient (id) on delete cascade,
  logged_by  uuid not null references public."user" (id),
  type       public.intake_type not null,
  timestamp  timestamptz not null default now(),
  detail     text,
  amount     text
);

create table public.issue_flag (
  id          uuid primary key default gen_random_uuid(),
  patient_id  uuid not null references public.patient (id) on delete cascade,
  raised_by   uuid not null references public."user" (id),
  severity    public.issue_severity not null,
  description text not null,
  status      public.issue_status not null default 'open',
  resolved_by uuid references public."user" (id),
  resolved_at timestamptz
);

create table public.message (
  id         uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patient (id) on delete cascade,
  sender_id  uuid not null references public."user" (id),
  body       text not null,
  urgent     boolean not null default false,
  created_at timestamptz not null default now(),
  read_by    jsonb not null default '[]'::jsonb
);

-- Indexes on foreign keys used by RLS checks and common queries
create index patient_membership_patient_id_idx on public.patient_membership (patient_id);
create index patient_membership_user_id_idx on public.patient_membership (user_id);
create index shift_patient_id_idx on public.shift (patient_id);
create index shift_caretaker_id_idx on public.shift (caretaker_id);
create index handoff_note_patient_id_idx on public.handoff_note (patient_id);
create index handoff_note_shift_id_idx on public.handoff_note (shift_id);
create index medication_patient_id_idx on public.medication (patient_id);
create index medication_log_patient_id_idx on public.medication_log (patient_id);
create index medication_log_medication_id_idx on public.medication_log (medication_id);
create index intake_log_patient_id_idx on public.intake_log (patient_id);
create index issue_flag_patient_id_idx on public.issue_flag (patient_id);
create index message_patient_id_idx on public.message (patient_id);

-- ---------------------------------------------------------------------------
-- Helper functions (security definer so RLS policies can consult
-- patient_membership without recursing into its own policies)
-- ---------------------------------------------------------------------------

-- The app-level user id (public."user".id) for the authenticated user.
create or replace function public.current_user_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select u.id from public."user" u where u.auth_id = auth.uid();
$$;

-- The caller's active role for a patient, or null if not an active member.
create or replace function public.my_role(p_patient_id uuid)
returns public.membership_role
language sql
stable
security definer
set search_path = public
as $$
  select pm.role
  from public.patient_membership pm
  join public."user" u on u.id = pm.user_id
  where pm.patient_id = p_patient_id
    and u.auth_id = auth.uid()
    and pm.status = 'active'
  limit 1;
$$;

-- True if the caller is an active member (any role) of the patient's team.
create or replace function public.is_active_member(p_patient_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.my_role(p_patient_id) is not null;
$$;

-- True if the caller shares at least one patient (both active) with p_user_id.
-- Used so care-team members can see each other's names.
create or replace function public.shares_patient_with(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.patient_membership mine
    join public."user" me on me.id = mine.user_id
    join public.patient_membership theirs
      on theirs.patient_id = mine.patient_id
    where me.auth_id = auth.uid()
      and mine.status = 'active'
      and theirs.status = 'active'
      and theirs.user_id = p_user_id
  );
$$;

revoke execute on function public.current_user_id() from public, anon;
revoke execute on function public.my_role(uuid) from public, anon;
revoke execute on function public.is_active_member(uuid) from public, anon;
revoke execute on function public.shares_patient_with(uuid) from public, anon;
grant execute on function public.current_user_id() to authenticated;
grant execute on function public.my_role(uuid) to authenticated;
grant execute on function public.is_active_member(uuid) to authenticated;
grant execute on function public.shares_patient_with(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Auth trigger: create a public."user" profile row on signup
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public."user" (auth_id, email, name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1))
  );
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------

-- Creating a patient and its first membership must be atomic (a bare insert
-- into patient would be an orphan row the creator can't read back), so
-- patient creation goes through this RPC. The caller becomes the
-- primary_caretaker.
create or replace function public.create_patient(
  p_name text,
  p_dob date default null,
  p_photo_url text default null,
  p_primary_conditions text default null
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

  insert into public.patient (name, dob, photo_url, primary_conditions)
  values (p_name, p_dob, p_photo_url, p_primary_conditions)
  returning * into v_patient;

  insert into public.patient_membership (patient_id, user_id, role, status, invited_by)
  values (v_patient.id, v_user_id, 'primary_caretaker', 'active', v_user_id);

  return v_patient;
end;
$$;

-- Accept a pending invite addressed to the caller. Done via RPC because an
-- UPDATE policy letting invitees touch their own row couldn't stop them from
-- also changing their assigned role.
create or replace function public.accept_invite(p_membership_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.patient_membership
  set status = 'active'
  where id = p_membership_id
    and user_id = public.current_user_id()
    and status = 'pending';

  if not found then
    raise exception 'No pending invite with that id for the current user';
  end if;
end;
$$;

revoke execute on function public.create_patient(text, date, text, text) from public, anon;
revoke execute on function public.accept_invite(uuid) from public, anon;
grant execute on function public.create_patient(text, date, text, text) to authenticated;
grant execute on function public.accept_invite(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public."user" enable row level security;
alter table public.patient enable row level security;
alter table public.patient_membership enable row level security;
alter table public.shift enable row level security;
alter table public.handoff_note enable row level security;
alter table public.medication enable row level security;
alter table public.medication_log enable row level security;
alter table public.intake_log enable row level security;
alter table public.issue_flag enable row level security;
alter table public.message enable row level security;

-- ----- user ----------------------------------------------------------------
-- Read: your own row, plus anyone you share an active patient team with.
-- Write: only your own row.

create policy "user_select" on public."user"
for select to authenticated
using (
  auth_id = (select auth.uid())
  or public.shares_patient_with(id)
);

create policy "user_insert_self" on public."user"
for insert to authenticated
with check (auth_id = (select auth.uid()));

create policy "user_update_self" on public."user"
for update to authenticated
using (auth_id = (select auth.uid()))
with check (auth_id = (select auth.uid()));

-- ----- patient ---------------------------------------------------------------
-- Read: any active member. Write: primary_caretaker only.
-- Insert happens only through create_patient() (no insert policy).

create policy "patient_select_members" on public.patient
for select to authenticated
using (public.is_active_member(id));

create policy "patient_update_primary" on public.patient
for update to authenticated
using (public.my_role(id) = 'primary_caretaker')
with check (public.my_role(id) = 'primary_caretaker');

create policy "patient_delete_primary" on public.patient
for delete to authenticated
using (public.my_role(id) = 'primary_caretaker');

-- ----- patient_membership ----------------------------------------------------
-- Read: your own memberships (incl. pending invites) + full roster if active member.
-- Invite (insert): primary_caretaker may invite any role;
--                  family_admin may invite 'family' only.
-- Update/remove: primary_caretaker on any row;
--                family_admin on 'family' rows only (and can't change the role
--                to anything other than 'family').
-- Invite acceptance goes through the accept_invite() RPC.

create policy "membership_select" on public.patient_membership
for select to authenticated
using (
  user_id = public.current_user_id()
  or public.is_active_member(patient_id)
);

create policy "membership_insert_invite" on public.patient_membership
for insert to authenticated
with check (
  invited_by = public.current_user_id()
  and (
    public.my_role(patient_id) = 'primary_caretaker'
    or (public.my_role(patient_id) = 'family_admin' and role = 'family')
  )
);

create policy "membership_update" on public.patient_membership
for update to authenticated
using (
  public.my_role(patient_id) = 'primary_caretaker'
  or (public.my_role(patient_id) = 'family_admin' and role = 'family')
)
with check (
  public.my_role(patient_id) = 'primary_caretaker'
  or (public.my_role(patient_id) = 'family_admin' and role = 'family')
);

create policy "membership_delete" on public.patient_membership
for delete to authenticated
using (
  public.my_role(patient_id) = 'primary_caretaker'
  or (public.my_role(patient_id) = 'family_admin' and role = 'family')
);

-- ----- shift -----------------------------------------------------------------
-- Read: any active member. Write: primary_caretaker only (per the permission
-- matrix, shift is not in the caretaker-writable list).

create policy "shift_select_members" on public.shift
for select to authenticated
using (public.is_active_member(patient_id));

create policy "shift_insert_primary" on public.shift
for insert to authenticated
with check (public.my_role(patient_id) = 'primary_caretaker');

create policy "shift_update_primary" on public.shift
for update to authenticated
using (public.my_role(patient_id) = 'primary_caretaker')
with check (public.my_role(patient_id) = 'primary_caretaker');

create policy "shift_delete_primary" on public.shift
for delete to authenticated
using (public.my_role(patient_id) = 'primary_caretaker');

-- ----- medication ------------------------------------------------------------
-- Read: any active member. Write: primary_caretaker only.

create policy "medication_select_members" on public.medication
for select to authenticated
using (public.is_active_member(patient_id));

create policy "medication_insert_primary" on public.medication
for insert to authenticated
with check (public.my_role(patient_id) = 'primary_caretaker');

create policy "medication_update_primary" on public.medication
for update to authenticated
using (public.my_role(patient_id) = 'primary_caretaker')
with check (public.my_role(patient_id) = 'primary_caretaker');

create policy "medication_delete_primary" on public.medication
for delete to authenticated
using (public.my_role(patient_id) = 'primary_caretaker');

-- ----- medication_log ----------------------------------------------------------
-- Read: any active member. Write: primary_caretaker and caretaker.
-- Caretakers can only attribute administration to themselves (or leave null);
-- primaries may attribute to anyone.

create policy "medication_log_select_members" on public.medication_log
for select to authenticated
using (public.is_active_member(patient_id));

create policy "medication_log_insert_carers" on public.medication_log
for insert to authenticated
with check (
  public.my_role(patient_id) = 'primary_caretaker'
  or (
    public.my_role(patient_id) = 'caretaker'
    and (administered_by is null or administered_by = public.current_user_id())
  )
);

create policy "medication_log_update_carers" on public.medication_log
for update to authenticated
using (public.my_role(patient_id) in ('primary_caretaker', 'caretaker'))
with check (public.my_role(patient_id) in ('primary_caretaker', 'caretaker'));

create policy "medication_log_delete_carers" on public.medication_log
for delete to authenticated
using (public.my_role(patient_id) in ('primary_caretaker', 'caretaker'));

-- ----- intake_log --------------------------------------------------------------
-- Read: any active member. Write: primary_caretaker and caretaker.
-- Caretakers log as themselves; primaries may log on anyone's behalf.

create policy "intake_log_select_members" on public.intake_log
for select to authenticated
using (public.is_active_member(patient_id));

create policy "intake_log_insert_carers" on public.intake_log
for insert to authenticated
with check (
  public.my_role(patient_id) = 'primary_caretaker'
  or (
    public.my_role(patient_id) = 'caretaker'
    and logged_by = public.current_user_id()
  )
);

create policy "intake_log_update_carers" on public.intake_log
for update to authenticated
using (public.my_role(patient_id) in ('primary_caretaker', 'caretaker'))
with check (public.my_role(patient_id) in ('primary_caretaker', 'caretaker'));

create policy "intake_log_delete_carers" on public.intake_log
for delete to authenticated
using (public.my_role(patient_id) in ('primary_caretaker', 'caretaker'));

-- ----- handoff_note --------------------------------------------------------------
-- Read: any active member. Write: primary_caretaker and caretaker.
-- Caretakers author notes as themselves.

create policy "handoff_note_select_members" on public.handoff_note
for select to authenticated
using (public.is_active_member(patient_id));

create policy "handoff_note_insert_carers" on public.handoff_note
for insert to authenticated
with check (
  public.my_role(patient_id) = 'primary_caretaker'
  or (
    public.my_role(patient_id) = 'caretaker'
    and author_id = public.current_user_id()
  )
);

create policy "handoff_note_update_carers" on public.handoff_note
for update to authenticated
using (public.my_role(patient_id) in ('primary_caretaker', 'caretaker'))
with check (public.my_role(patient_id) in ('primary_caretaker', 'caretaker'));

create policy "handoff_note_delete_carers" on public.handoff_note
for delete to authenticated
using (public.my_role(patient_id) in ('primary_caretaker', 'caretaker'));

-- ----- issue_flag ----------------------------------------------------------------
-- Read: any active member. Write: primary_caretaker and caretaker.
-- Caretakers raise flags as themselves.

create policy "issue_flag_select_members" on public.issue_flag
for select to authenticated
using (public.is_active_member(patient_id));

create policy "issue_flag_insert_carers" on public.issue_flag
for insert to authenticated
with check (
  public.my_role(patient_id) = 'primary_caretaker'
  or (
    public.my_role(patient_id) = 'caretaker'
    and raised_by = public.current_user_id()
  )
);

create policy "issue_flag_update_carers" on public.issue_flag
for update to authenticated
using (public.my_role(patient_id) in ('primary_caretaker', 'caretaker'))
with check (public.my_role(patient_id) in ('primary_caretaker', 'caretaker'));

create policy "issue_flag_delete_carers" on public.issue_flag
for delete to authenticated
using (public.my_role(patient_id) in ('primary_caretaker', 'caretaker'));

-- ----- message -------------------------------------------------------------------
-- Read: any active member.
-- Send: primary_caretaker (full write), family, family_admin — exactly per
-- the permission matrix, which does not grant message-sending to caretaker.
-- Senders must send as themselves. Update/delete: primary_caretaker only.

create policy "message_select_members" on public.message
for select to authenticated
using (public.is_active_member(patient_id));

create policy "message_insert_senders" on public.message
for insert to authenticated
with check (
  sender_id = public.current_user_id()
  and public.my_role(patient_id) in ('primary_caretaker', 'family', 'family_admin')
);

create policy "message_update_primary" on public.message
for update to authenticated
using (public.my_role(patient_id) = 'primary_caretaker')
with check (public.my_role(patient_id) = 'primary_caretaker');

create policy "message_delete_primary" on public.message
for delete to authenticated
using (public.my_role(patient_id) = 'primary_caretaker');
