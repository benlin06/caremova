-- Configurable per-role permissions, for a primary_caretaker who wants a
-- specific patient's care team run looser or tighter than the app's
-- defaults — e.g. letting a trusted caretaker manage flag presets, or
-- turning off document upload for a family_admin who shouldn't be filing
-- paperwork on this particular patient.
--
-- Deliberately NOT a general-purpose permission system: the seven
-- capabilities below are exactly the ones that already exist as hardcoded
-- role checks somewhere in the app (see each policy this migration
-- replaces). Nothing here is configurable that wasn't already a fixed rule
-- before this migration — this only makes those particular rules
-- per-patient and per-role instead of global constants. In particular nothing
-- here ever touches primary_caretaker's own access (always full, never
-- configurable) or the handful of things that stay primary-only no matter
-- what: deleting a patient, inviting/removing a caretaker, transferring the
-- primary role, correcting a shift's own hours. Those aren't in the
-- capability list at all, so there's no toggle that could weaken them.
--
-- Two of the seven — can_export_reports and can_view_activity_log — are
-- enforced in the app only, not in RLS: both just read rows (medication_log,
-- intake_log, issue_flag, handoff_note, shift) that are already, and must
-- stay, readable by every active member for other features (Today's
-- Medications, This Shift So Far, Coverage). RLS filters rows, not the
-- *reason* a query was made, so there's no way to let someone read a
-- medication_log row for the Shift screen but not for the Activity Log
-- without breaking the Shift screen. If that distinction ever needs to be
-- airtight, it would need those two views to run through a security-definer
-- RPC instead of a direct table read — not done here, since it would be a
-- much bigger change for a UI-only screen no data actually leaves through.
--
-- Defaults match pre-migration behavior exactly, so a patient nobody has
-- touched this for behaves identically to before. See
-- default_role_capability() below for the exact matrix, lifted from:
--   can_log_care             — any active member could log intake_log/
--                               medication_log/issue_flag/handoff_note as
--                               themselves (20260811020000); caretaker and
--                               family_admin could also start a shift
--   can_upload_documents     — primary_caretaker + caretaker (20260811030000)
--   can_view_documents       — any active member (20260811030000)
--   can_view_audit_trail     — any active member (20260812000000)
--   can_export_reports       — any active member (UI-only; lib/care-report.ts)
--   can_manage_flag_presets  — primary_caretaker only (20260724040000)
--   can_view_activity_log    — any active member (UI-only)

-- ---------------------------------------------------------------------------
-- Table
-- ---------------------------------------------------------------------------

-- One row per (patient, role) that a primary_caretaker has actually touched.
-- No row at all — the common case — means "use the defaults", read by
-- has_capability() below rather than baked into this table's column
-- defaults, since the correct default varies by capability *and* by role
-- (can_upload_documents defaults true for caretaker, false for the other
-- two) and a single column default can't express that.
create table public.patient_role_settings (
  id                      uuid primary key default gen_random_uuid(),
  patient_id              uuid not null references public.patient (id) on delete cascade,
  role                    public.membership_role not null,
  can_log_care            boolean,
  can_upload_documents    boolean,
  can_view_documents      boolean,
  can_view_audit_trail    boolean,
  can_export_reports      boolean,
  can_manage_flag_presets boolean,
  can_view_activity_log   boolean,
  updated_at              timestamptz not null default now(),
  updated_by              uuid references public."user" (id) on delete set null,
  unique (patient_id, role),
  constraint patient_role_settings_role_not_primary check (role <> 'primary_caretaker')
);

create index patient_role_settings_patient_id_idx
  on public.patient_role_settings (patient_id);

alter table public.patient_role_settings enable row level security;

-- Read: primary_caretaker only, via the effective_role_capabilities() RPC
-- below for the settings screen (which needs the merged, defaults-applied
-- view of all three roles at once). This table-level policy exists as a
-- second line of defense for that RPC and for direct debugging queries —
-- not the primary read path. No policy at all covers insert/update/delete;
-- every write goes through set_role_capability(), which is security
-- definer and enforces the same primary_caretaker check plus a role/
-- capability whitelist that a raw table write couldn't.
create policy "patient_role_settings_select_primary" on public.patient_role_settings
for select to authenticated
using (public.my_role(patient_id) = 'primary_caretaker');

revoke insert, update, delete on public.patient_role_settings from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Defaults
-- ---------------------------------------------------------------------------

-- The pre-migration hardcoded rule for one (role, capability) pair — the
-- single source of truth both has_capability() (read path) and
-- set_role_capability() (write path, for the columns a given toggle isn't
-- touching) fall back to. Keeping it in one immutable function means the
-- matrix is defined exactly once, not once in SQL and again in application
-- code.
create or replace function public.default_role_capability(
  p_role public.membership_role,
  p_capability text
)
returns boolean
language sql
immutable
set search_path = public
as $$
  select case p_capability
    when 'can_log_care'            then true
    when 'can_upload_documents'    then p_role = 'caretaker'
    when 'can_view_documents'      then true
    when 'can_view_audit_trail'    then true
    when 'can_export_reports'      then true
    when 'can_manage_flag_presets' then false
    when 'can_view_activity_log'   then true
    else false
  end;
$$;

revoke execute on function public.default_role_capability(public.membership_role, text) from public, anon;
grant execute on function public.default_role_capability(public.membership_role, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Read path
-- ---------------------------------------------------------------------------

-- Whether the caller currently has p_capability on p_patient_id — the one
-- function every RLS policy below calls. primary_caretaker is always true
-- and short-circuits before touching patient_role_settings at all, which is
-- what keeps "primary_caretaker always has full access" true regardless of
-- what this table ever holds. A non-member (my_role is null) is always
-- false, so callers don't also need an is_active_member() check alongside
-- this one.
create or replace function public.has_capability(p_patient_id uuid, p_capability text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_role  public.membership_role := public.my_role(p_patient_id);
  v_value boolean;
begin
  if v_role is null then
    return false;
  end if;
  if v_role = 'primary_caretaker' then
    return true;
  end if;

  select
    case p_capability
      when 'can_log_care'            then can_log_care
      when 'can_upload_documents'    then can_upload_documents
      when 'can_view_documents'      then can_view_documents
      when 'can_view_audit_trail'    then can_view_audit_trail
      when 'can_export_reports'      then can_export_reports
      when 'can_manage_flag_presets' then can_manage_flag_presets
      when 'can_view_activity_log'   then can_view_activity_log
    end
  into v_value
  from public.patient_role_settings
  where patient_id = p_patient_id and role = v_role;

  return coalesce(v_value, public.default_role_capability(v_role, p_capability));
end;
$$;

revoke execute on function public.has_capability(uuid, text) from public, anon;
grant execute on function public.has_capability(uuid, text) to authenticated;

-- All seven of the caller's own effective capabilities on one patient, in
-- one round trip — what the Shift and Patient screens use to decide what to
-- show, instead of one has_capability() call per gate. Empty result (not a
-- row of falses) for a non-member, matching is_active_member()'s shape.
create or replace function public.my_capabilities(p_patient_id uuid)
returns table (
  can_log_care            boolean,
  can_upload_documents    boolean,
  can_view_documents      boolean,
  can_view_audit_trail    boolean,
  can_export_reports      boolean,
  can_manage_flag_presets boolean,
  can_view_activity_log   boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select
    public.has_capability(p_patient_id, 'can_log_care'),
    public.has_capability(p_patient_id, 'can_upload_documents'),
    public.has_capability(p_patient_id, 'can_view_documents'),
    public.has_capability(p_patient_id, 'can_view_audit_trail'),
    public.has_capability(p_patient_id, 'can_export_reports'),
    public.has_capability(p_patient_id, 'can_manage_flag_presets'),
    public.has_capability(p_patient_id, 'can_view_activity_log')
  where public.is_active_member(p_patient_id);
$$;

revoke execute on function public.my_capabilities(uuid) from public, anon;
grant execute on function public.my_capabilities(uuid) to authenticated;

-- The Permissions settings screen's read: all three configurable roles at
-- once, each merged with defaults so a role with no row yet still shows its
-- true effective state rather than a blank. primary_caretaker-only, same as
-- the table's own select policy — raises rather than returning an empty set,
-- so the screen can tell "you can't see this" apart from "nothing's set".
create or replace function public.effective_role_capabilities(p_patient_id uuid)
returns table (
  role                    public.membership_role,
  can_log_care            boolean,
  can_upload_documents    boolean,
  can_view_documents      boolean,
  can_view_audit_trail    boolean,
  can_export_reports      boolean,
  can_manage_flag_presets boolean,
  can_view_activity_log   boolean
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if public.my_role(p_patient_id) is distinct from 'primary_caretaker' then
    raise exception 'Only the primary caretaker can view role permissions';
  end if;

  return query
  select
    r.role,
    coalesce(s.can_log_care, public.default_role_capability(r.role, 'can_log_care')),
    coalesce(s.can_upload_documents, public.default_role_capability(r.role, 'can_upload_documents')),
    coalesce(s.can_view_documents, public.default_role_capability(r.role, 'can_view_documents')),
    coalesce(s.can_view_audit_trail, public.default_role_capability(r.role, 'can_view_audit_trail')),
    coalesce(s.can_export_reports, public.default_role_capability(r.role, 'can_export_reports')),
    coalesce(s.can_manage_flag_presets, public.default_role_capability(r.role, 'can_manage_flag_presets')),
    coalesce(s.can_view_activity_log, public.default_role_capability(r.role, 'can_view_activity_log'))
  from unnest(enum_range(null::public.membership_role)) as r(role)
  left join public.patient_role_settings s
    on s.patient_id = p_patient_id and s.role = r.role
  where r.role <> 'primary_caretaker'
  order by r.role;
end;
$$;

revoke execute on function public.effective_role_capabilities(uuid) from public, anon;
grant execute on function public.effective_role_capabilities(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Write path
-- ---------------------------------------------------------------------------

-- Flips exactly one capability for one role on one patient. plpgsql with an
-- explicit whitelist (rather than dynamic SQL building a column name from
-- p_capability) so an unrecognised string is a clean error instead of a
-- runway to arbitrary column access. On first touch for a (patient, role)
-- pair this inserts a full row seeded from the current defaults for every
-- *other* column, so a role that's never been customized before doesn't
-- momentarily fall back to NULL (== "undefined") on six capabilities just
-- because the seventh was just set explicitly.
create or replace function public.set_role_capability(
  p_patient_id uuid,
  p_role public.membership_role,
  p_capability text,
  p_enabled boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller_id uuid := public.current_user_id();
begin
  if public.my_role(p_patient_id) is distinct from 'primary_caretaker' then
    raise exception 'Only the primary caretaker can change role permissions';
  end if;
  if p_role = 'primary_caretaker' then
    raise exception 'The primary caretaker''s permissions are not configurable';
  end if;
  if p_capability not in (
    'can_log_care', 'can_upload_documents', 'can_view_documents',
    'can_view_audit_trail', 'can_export_reports', 'can_manage_flag_presets',
    'can_view_activity_log'
  ) then
    raise exception 'Unknown capability: %', p_capability;
  end if;

  insert into public.patient_role_settings (
    patient_id, role,
    can_log_care, can_upload_documents, can_view_documents,
    can_view_audit_trail, can_export_reports, can_manage_flag_presets,
    can_view_activity_log, updated_by
  )
  values (
    p_patient_id, p_role,
    case when p_capability = 'can_log_care' then p_enabled
      else public.default_role_capability(p_role, 'can_log_care') end,
    case when p_capability = 'can_upload_documents' then p_enabled
      else public.default_role_capability(p_role, 'can_upload_documents') end,
    case when p_capability = 'can_view_documents' then p_enabled
      else public.default_role_capability(p_role, 'can_view_documents') end,
    case when p_capability = 'can_view_audit_trail' then p_enabled
      else public.default_role_capability(p_role, 'can_view_audit_trail') end,
    case when p_capability = 'can_export_reports' then p_enabled
      else public.default_role_capability(p_role, 'can_export_reports') end,
    case when p_capability = 'can_manage_flag_presets' then p_enabled
      else public.default_role_capability(p_role, 'can_manage_flag_presets') end,
    case when p_capability = 'can_view_activity_log' then p_enabled
      else public.default_role_capability(p_role, 'can_view_activity_log') end,
    v_caller_id
  )
  on conflict (patient_id, role) do update set
    can_log_care            = case when p_capability = 'can_log_care'
      then p_enabled else patient_role_settings.can_log_care end,
    can_upload_documents    = case when p_capability = 'can_upload_documents'
      then p_enabled else patient_role_settings.can_upload_documents end,
    can_view_documents      = case when p_capability = 'can_view_documents'
      then p_enabled else patient_role_settings.can_view_documents end,
    can_view_audit_trail    = case when p_capability = 'can_view_audit_trail'
      then p_enabled else patient_role_settings.can_view_audit_trail end,
    can_export_reports      = case when p_capability = 'can_export_reports'
      then p_enabled else patient_role_settings.can_export_reports end,
    can_manage_flag_presets = case when p_capability = 'can_manage_flag_presets'
      then p_enabled else patient_role_settings.can_manage_flag_presets end,
    can_view_activity_log   = case when p_capability = 'can_view_activity_log'
      then p_enabled else patient_role_settings.can_view_activity_log end,
    updated_at = now(),
    updated_by = v_caller_id;
end;
$$;

revoke execute on function public.set_role_capability(uuid, public.membership_role, text, boolean) from public, anon;
grant execute on function public.set_role_capability(uuid, public.membership_role, text, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- can_log_care — shift start, and every direct-logging table
-- ---------------------------------------------------------------------------

-- Replaces 20260811020000's version: adds a can_log_care check alongside the
-- existing role/claimed-slot test, so disabling this for (say) family_admin
-- on one patient closes both the shift-worker path AND the claimed-slot
-- bridge — a family member could otherwise route around a disabled
-- can_log_care by claiming a calendar slot, since has_claimed_slot_now on
-- its own only proves membership plus a claim, not this capability.
drop policy if exists "shift_insert_shift_workers" on public.shift;
create policy "shift_insert_shift_workers" on public.shift
for insert to authenticated
with check (
  public.my_role(patient_id) = 'primary_caretaker'
  or (
    caretaker_id = public.current_user_id()
    and public.has_capability(patient_id, 'can_log_care')
    and (
      public.my_role(patient_id) in ('caretaker', 'family_admin')
      or public.has_claimed_slot_now(patient_id)
    )
  )
);

-- shift_update_own (ending/correcting a shift you already hold) is
-- deliberately left untouched — see its own comment in 20260811020000.
-- Someone whose can_log_care is revoked mid-shift can still close out the
-- shift they legitimately started; they just can't log anything new to it
-- (every table below) or start another one (above).

drop policy if exists "intake_log_insert_members" on public.intake_log;
create policy "intake_log_insert_members" on public.intake_log
for insert to authenticated
with check (
  public.my_role(patient_id) = 'primary_caretaker'
  or (public.has_capability(patient_id, 'can_log_care') and logged_by = public.current_user_id())
);

drop policy if exists "intake_log_update_members" on public.intake_log;
create policy "intake_log_update_members" on public.intake_log
for update to authenticated
using (
  public.my_role(patient_id) = 'primary_caretaker'
  or (
    public.has_capability(patient_id, 'can_log_care')
    and (
      public.my_role(patient_id) = 'caretaker'
      or logged_by = public.current_user_id()
      or public.has_claimed_slot_now(patient_id)
    )
  )
)
with check (
  public.my_role(patient_id) = 'primary_caretaker'
  or (
    public.has_capability(patient_id, 'can_log_care')
    and (
      public.my_role(patient_id) = 'caretaker'
      or logged_by = public.current_user_id()
      or public.has_claimed_slot_now(patient_id)
    )
  )
);

drop policy if exists "intake_log_delete_members" on public.intake_log;
create policy "intake_log_delete_members" on public.intake_log
for delete to authenticated
using (
  public.my_role(patient_id) = 'primary_caretaker'
  or (
    public.has_capability(patient_id, 'can_log_care')
    and (
      public.my_role(patient_id) = 'caretaker'
      or logged_by = public.current_user_id()
      or public.has_claimed_slot_now(patient_id)
    )
  )
);

drop policy if exists "medication_log_insert_members" on public.medication_log;
create policy "medication_log_insert_members" on public.medication_log
for insert to authenticated
with check (
  public.my_role(patient_id) = 'primary_caretaker'
  or (
    public.has_capability(patient_id, 'can_log_care')
    and (administered_by is null or administered_by = public.current_user_id())
  )
);

drop policy if exists "medication_log_update_members" on public.medication_log;
create policy "medication_log_update_members" on public.medication_log
for update to authenticated
using (
  public.my_role(patient_id) = 'primary_caretaker'
  or (
    public.has_capability(patient_id, 'can_log_care')
    and (
      public.my_role(patient_id) = 'caretaker'
      or administered_by = public.current_user_id()
      or public.has_claimed_slot_now(patient_id)
    )
  )
)
with check (
  public.my_role(patient_id) = 'primary_caretaker'
  or (
    public.has_capability(patient_id, 'can_log_care')
    and (
      public.my_role(patient_id) = 'caretaker'
      or administered_by = public.current_user_id()
      or public.has_claimed_slot_now(patient_id)
    )
  )
);

drop policy if exists "medication_log_delete_members" on public.medication_log;
create policy "medication_log_delete_members" on public.medication_log
for delete to authenticated
using (
  public.my_role(patient_id) = 'primary_caretaker'
  or (
    public.has_capability(patient_id, 'can_log_care')
    and (
      public.my_role(patient_id) = 'caretaker'
      or administered_by = public.current_user_id()
      or public.has_claimed_slot_now(patient_id)
    )
  )
);

drop policy if exists "issue_flag_insert_members" on public.issue_flag;
create policy "issue_flag_insert_members" on public.issue_flag
for insert to authenticated
with check (
  public.my_role(patient_id) = 'primary_caretaker'
  or (public.has_capability(patient_id, 'can_log_care') and raised_by = public.current_user_id())
);

drop policy if exists "issue_flag_update_members" on public.issue_flag;
create policy "issue_flag_update_members" on public.issue_flag
for update to authenticated
using (
  public.my_role(patient_id) = 'primary_caretaker'
  or (
    public.has_capability(patient_id, 'can_log_care')
    and (
      public.my_role(patient_id) = 'caretaker'
      or raised_by = public.current_user_id()
      or public.has_claimed_slot_now(patient_id)
    )
  )
)
with check (
  public.my_role(patient_id) = 'primary_caretaker'
  or (
    public.has_capability(patient_id, 'can_log_care')
    and (
      public.my_role(patient_id) = 'caretaker'
      or raised_by = public.current_user_id()
      or public.has_claimed_slot_now(patient_id)
    )
  )
);

drop policy if exists "issue_flag_delete_members" on public.issue_flag;
create policy "issue_flag_delete_members" on public.issue_flag
for delete to authenticated
using (
  public.my_role(patient_id) = 'primary_caretaker'
  or (
    public.has_capability(patient_id, 'can_log_care')
    and (
      public.my_role(patient_id) = 'caretaker'
      or raised_by = public.current_user_id()
      or public.has_claimed_slot_now(patient_id)
    )
  )
);

-- End Shift writes the handoff note before stamping ended_at, so whoever can
-- log care must be able to author one — same reasoning as 20260811020000.
drop policy if exists "handoff_note_insert_members" on public.handoff_note;
create policy "handoff_note_insert_members" on public.handoff_note
for insert to authenticated
with check (
  public.my_role(patient_id) = 'primary_caretaker'
  or (public.has_capability(patient_id, 'can_log_care') and author_id = public.current_user_id())
);

-- Correcting a handoff note's text was, and stays, caretaker+primary only
-- (never opened to family/family_admin) — can_log_care only gates *whether*
-- a caretaker still has that standing access, not who else gets it.
drop policy if exists "handoff_note_update_carers" on public.handoff_note;
create policy "handoff_note_update_carers" on public.handoff_note
for update to authenticated
using (
  public.my_role(patient_id) = 'primary_caretaker'
  or (public.my_role(patient_id) = 'caretaker' and public.has_capability(patient_id, 'can_log_care'))
)
with check (
  public.my_role(patient_id) = 'primary_caretaker'
  or (public.my_role(patient_id) = 'caretaker' and public.has_capability(patient_id, 'can_log_care'))
);

drop policy if exists "handoff_note_delete_carers" on public.handoff_note;
create policy "handoff_note_delete_carers" on public.handoff_note
for delete to authenticated
using (
  public.my_role(patient_id) = 'primary_caretaker'
  or (public.my_role(patient_id) = 'caretaker' and public.has_capability(patient_id, 'can_log_care'))
);

-- ---------------------------------------------------------------------------
-- can_view_documents / can_upload_documents
-- ---------------------------------------------------------------------------

drop policy if exists "patient_document_select_members" on public.patient_document;
create policy "patient_document_select_members" on public.patient_document
for select to authenticated
using (public.has_capability(patient_id, 'can_view_documents'));

drop policy if exists "patient_document_insert_caretakers" on public.patient_document;
create policy "patient_document_insert_caretakers" on public.patient_document
for insert to authenticated
with check (
  public.has_capability(patient_id, 'can_upload_documents')
  and storage_path like patient_id::text || '/%'
);

-- patient_document_delete_primary is untouched: document deletion stays
-- primary_caretaker-only, not one of the seven configurable capabilities.

drop policy if exists "patient_document_object_select_members" on storage.objects;
create policy "patient_document_object_select_members" on storage.objects
for select to authenticated
using (
  bucket_id = 'patient-documents'
  and public.has_capability(public.storage_patient_id(name), 'can_view_documents')
);

drop policy if exists "patient_document_object_insert_caretakers" on storage.objects;
create policy "patient_document_object_insert_caretakers" on storage.objects
for insert to authenticated
with check (
  bucket_id = 'patient-documents'
  and public.has_capability(public.storage_patient_id(name), 'can_upload_documents')
);

-- ---------------------------------------------------------------------------
-- can_view_audit_trail
-- ---------------------------------------------------------------------------

drop policy if exists "record_edit_select_members" on public.record_edit;
create policy "record_edit_select_members" on public.record_edit
for select to authenticated
using (public.has_capability(patient_id, 'can_view_audit_trail'));

-- ---------------------------------------------------------------------------
-- can_manage_flag_presets
-- ---------------------------------------------------------------------------

-- Was primary_caretaker-only outright (20260724040000); now primary always,
-- plus whichever roles this patient's primary_caretaker has opted in.
drop policy if exists "patient_flag_preset_insert_primary" on public.patient_flag_preset;
create policy "patient_flag_preset_insert_primary" on public.patient_flag_preset
for insert to authenticated
with check (public.has_capability(patient_id, 'can_manage_flag_presets'));

drop policy if exists "patient_flag_preset_update_primary" on public.patient_flag_preset;
create policy "patient_flag_preset_update_primary" on public.patient_flag_preset
for update to authenticated
using (public.has_capability(patient_id, 'can_manage_flag_presets'))
with check (public.has_capability(patient_id, 'can_manage_flag_presets'));

drop policy if exists "patient_flag_preset_delete_primary" on public.patient_flag_preset;
create policy "patient_flag_preset_delete_primary" on public.patient_flag_preset
for delete to authenticated
using (public.has_capability(patient_id, 'can_manage_flag_presets'));
