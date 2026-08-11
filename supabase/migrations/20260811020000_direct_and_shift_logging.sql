-- Splits care logging into two shapes that the schema previously conflated.
--
--   * Shift-based logging — primary_caretaker, caretaker and (new here)
--     family_admin clock on, log against a running shift, and clock off with
--     a handoff note. This is the working caretaker's flow and is unchanged
--     except that family_admin was silently locked out of it: every shift
--     policy named 'primary_caretaker' or 'caretaker' explicitly, so a
--     family_admin's Start Shift insert was refused by RLS.
--
--   * Direct logging — a family member watching their own relative doesn't
--     work a rota and shouldn't have to declare a shift to record that a
--     tablet was taken. Until now 'family' could not write to intake_log,
--     medication_log or issue_flag at all, so the Shift screen's action tiles
--     (gated behind an active shift they could never start) were the only
--     symptom of a permission gap that went all the way down.
--
-- And one bridge between them: claiming a slot on the calendar temporarily
-- lets a family member work that slot as a shift — see has_claimed_slot_now.
--
-- The self-attribution rule stays exactly as it was: everyone below writes
-- rows as themselves (logged_by / raised_by / author_id / administered_by =
-- me); only a primary_caretaker may record something on another member's
-- behalf.
--
-- And the membership rule stays too: every policy here is guarded by
-- is_active_member, directly or through my_role/has_claimed_slot_now. "Rows I
-- logged myself" is never sufficient on its own — someone removed from a care
-- team must not be able to go back and rewrite what they wrote while they
-- were on it.
--
-- Safe to re-run: every create is preceded by a drop of its own name as well
-- as of the policy it replaces.

-- ---------------------------------------------------------------------------
-- Claimed-slot bridge
-- ---------------------------------------------------------------------------

-- True when the caller has personally claimed a scheduled_shift on this
-- patient that covers right now. This is the alternate condition, alongside
-- role, for "may start/work a shift" — claiming Thursday night is what earns
-- a family member the shift flow for Thursday night, and nothing else.
--
-- The 60-minute lead matches START_EARLY_MINUTES in hooks/use-shift-coverage.ts
-- (and therefore the Start Shift button the UI puts in front of them): people
-- arrive before the hour they agreed to, and a permission that lags the button
-- by half an hour just reads as a broken button.
--
-- Deliberately *not* used to gate ending a shift — see shift_update_own.
create or replace function public.has_claimed_slot_now(p_patient_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_active_member(p_patient_id)
    and exists (
      select 1
      from public.scheduled_shift s
      where s.patient_id = p_patient_id
        and s.caretaker_id = public.current_user_id()
        and s.starts_at <= now() + interval '60 minutes'
        and s.ends_at > now()
    );
$$;

revoke execute on function public.has_claimed_slot_now(uuid) from public, anon;
grant execute on function public.has_claimed_slot_now(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- shift
-- ---------------------------------------------------------------------------

-- Replaces shift_insert_primary (20260714000000) and
-- shift_insert_caretaker_self (20260714010000) with one policy that says who
-- may clock on, in one place. primary_caretaker keeps the unrestricted insert
-- it had (it may open a shift row on someone else's behalf); everyone else
-- may only start their own.
drop policy if exists "shift_insert_primary" on public.shift;
drop policy if exists "shift_insert_caretaker_self" on public.shift;
drop policy if exists "shift_insert_shift_workers" on public.shift;

create policy "shift_insert_shift_workers" on public.shift
for insert to authenticated
with check (
  public.my_role(patient_id) = 'primary_caretaker'
  or (
    caretaker_id = public.current_user_id()
    and (
      public.my_role(patient_id) in ('caretaker', 'family_admin')
      or public.has_claimed_slot_now(patient_id)
    )
  )
);

-- Ending (or correcting) a shift row that is already yours is allowed for any
-- active member, with no role or claimed-slot test. That asymmetry with the
-- insert above is the point: the row only exists because the insert policy
-- let it, and a family member whose claimed slot has since ended must still
-- be able to close the shift they legitimately started. Gating the update on
-- has_claimed_slot_now would strand them on an open shift at exactly the
-- moment the slot runs out — which is when people actually press End Shift.
drop policy if exists "shift_update_caretaker_self" on public.shift;
drop policy if exists "shift_update_own" on public.shift;

create policy "shift_update_own" on public.shift
for update to authenticated
using (public.is_active_member(patient_id) and caretaker_id = public.current_user_id())
with check (public.is_active_member(patient_id) and caretaker_id = public.current_user_id());

-- shift_update_primary / shift_select_members / shift_delete_primary are left
-- exactly as they were.

-- ---------------------------------------------------------------------------
-- handoff_note
-- ---------------------------------------------------------------------------

-- End Shift writes the handoff note and then stamps ended_at, so anyone who
-- can end a shift must be able to author its note — otherwise the first half
-- of End Shift fails and the shift never closes.
drop policy if exists "handoff_note_insert_carers" on public.handoff_note;
drop policy if exists "handoff_note_insert_members" on public.handoff_note;

create policy "handoff_note_insert_members" on public.handoff_note
for insert to authenticated
with check (
  public.my_role(patient_id) = 'primary_caretaker'
  or (public.is_active_member(patient_id) and author_id = public.current_user_id())
);

-- ---------------------------------------------------------------------------
-- intake_log  (food/fluid, sleep, activity, status check)
-- ---------------------------------------------------------------------------

-- Insert: any active member, as themselves. This is the whole of "family can
-- log directly" — check-ins, intake, sleep and activities all land here.
drop policy if exists "intake_log_insert_carers" on public.intake_log;
drop policy if exists "intake_log_insert_members" on public.intake_log;

create policy "intake_log_insert_members" on public.intake_log
for insert to authenticated
with check (
  public.my_role(patient_id) = 'primary_caretaker'
  or (public.is_active_member(patient_id) and logged_by = public.current_user_id())
);

-- Update/delete: the working carers on anything, everyone else on their own
-- entries. Two things need this beyond plain corrections — ending a sleep or
-- activity session is an update to the row that started it, and the Activity
-- Log's undo is a delete. A family member who logged a nap can close it out
-- and can take back their own mistake; they cannot rewrite a caretaker's
-- record. While they're working a claimed slot they get the carer's reach,
-- because closing out the session the previous shift left open is part of
-- working the shift.
drop policy if exists "intake_log_update_carers" on public.intake_log;
drop policy if exists "intake_log_delete_carers" on public.intake_log;
drop policy if exists "intake_log_update_members" on public.intake_log;
drop policy if exists "intake_log_delete_members" on public.intake_log;

create policy "intake_log_update_members" on public.intake_log
for update to authenticated
using (
  public.is_active_member(patient_id)
  and (
    public.my_role(patient_id) in ('primary_caretaker', 'caretaker')
    or logged_by = public.current_user_id()
    or public.has_claimed_slot_now(patient_id)
  )
)
with check (
  public.is_active_member(patient_id)
  and (
    public.my_role(patient_id) in ('primary_caretaker', 'caretaker')
    or logged_by = public.current_user_id()
    or public.has_claimed_slot_now(patient_id)
  )
);

create policy "intake_log_delete_members" on public.intake_log
for delete to authenticated
using (
  public.is_active_member(patient_id)
  and (
    public.my_role(patient_id) in ('primary_caretaker', 'caretaker')
    or logged_by = public.current_user_id()
    or public.has_claimed_slot_now(patient_id)
  )
);

-- ---------------------------------------------------------------------------
-- medication_log
-- ---------------------------------------------------------------------------

-- Same shape as intake_log, keyed on administered_by (this table's "who did
-- it" column). Note the existing `administered_by is null` allowance is kept:
-- a dose can be recorded as given without naming who gave it.
drop policy if exists "medication_log_insert_carers" on public.medication_log;
drop policy if exists "medication_log_update_carers" on public.medication_log;
drop policy if exists "medication_log_delete_carers" on public.medication_log;
drop policy if exists "medication_log_insert_members" on public.medication_log;
drop policy if exists "medication_log_update_members" on public.medication_log;
drop policy if exists "medication_log_delete_members" on public.medication_log;

create policy "medication_log_insert_members" on public.medication_log
for insert to authenticated
with check (
  public.my_role(patient_id) = 'primary_caretaker'
  or (
    public.is_active_member(patient_id)
    and (administered_by is null or administered_by = public.current_user_id())
  )
);

create policy "medication_log_update_members" on public.medication_log
for update to authenticated
using (
  public.is_active_member(patient_id)
  and (
    public.my_role(patient_id) in ('primary_caretaker', 'caretaker')
    or administered_by = public.current_user_id()
    or public.has_claimed_slot_now(patient_id)
  )
)
with check (
  public.is_active_member(patient_id)
  and (
    public.my_role(patient_id) in ('primary_caretaker', 'caretaker')
    or administered_by = public.current_user_id()
    or public.has_claimed_slot_now(patient_id)
  )
);

create policy "medication_log_delete_members" on public.medication_log
for delete to authenticated
using (
  public.is_active_member(patient_id)
  and (
    public.my_role(patient_id) in ('primary_caretaker', 'caretaker')
    or administered_by = public.current_user_id()
    or public.has_claimed_slot_now(patient_id)
  )
);

-- ---------------------------------------------------------------------------
-- issue_flag
-- ---------------------------------------------------------------------------

-- Raising a flag is the most important thing a family member can do from the
-- Check In sheet — a Concerning/Urgent check-in raises one automatically, so
-- without this the whole check-in fails halfway through.
drop policy if exists "issue_flag_insert_carers" on public.issue_flag;
drop policy if exists "issue_flag_update_carers" on public.issue_flag;
drop policy if exists "issue_flag_delete_carers" on public.issue_flag;
drop policy if exists "issue_flag_insert_members" on public.issue_flag;
drop policy if exists "issue_flag_update_members" on public.issue_flag;
drop policy if exists "issue_flag_delete_members" on public.issue_flag;

create policy "issue_flag_insert_members" on public.issue_flag
for insert to authenticated
with check (
  public.my_role(patient_id) = 'primary_caretaker'
  or (public.is_active_member(patient_id) and raised_by = public.current_user_id())
);

create policy "issue_flag_update_members" on public.issue_flag
for update to authenticated
using (
  public.is_active_member(patient_id)
  and (
    public.my_role(patient_id) in ('primary_caretaker', 'caretaker')
    or raised_by = public.current_user_id()
    or public.has_claimed_slot_now(patient_id)
  )
)
with check (
  public.is_active_member(patient_id)
  and (
    public.my_role(patient_id) in ('primary_caretaker', 'caretaker')
    or raised_by = public.current_user_id()
    or public.has_claimed_slot_now(patient_id)
  )
);

create policy "issue_flag_delete_members" on public.issue_flag
for delete to authenticated
using (
  public.is_active_member(patient_id)
  and (
    public.my_role(patient_id) in ('primary_caretaker', 'caretaker')
    or raised_by = public.current_user_id()
    or public.has_claimed_slot_now(patient_id)
  )
);

-- ---------------------------------------------------------------------------
-- scheduled_shift
-- ---------------------------------------------------------------------------

-- Claiming is what unlocks the shift flow for a family member, so the claim
-- itself has to be reachable by them. Any active member may now take an open
-- slot or drop the one they hold; nobody but the primary_caretaker may take a
-- slot off someone else, which was and remains the rule that matters here.
--
-- *Posting* slots (insert) is untouched: deciding what the rota looks like is
-- still the caretakers' job.
drop policy if exists "scheduled_shift_update_carers" on public.scheduled_shift;
drop policy if exists "scheduled_shift_update_members" on public.scheduled_shift;

create policy "scheduled_shift_update_members" on public.scheduled_shift
for update to authenticated
using (
  public.my_role(patient_id) = 'primary_caretaker'
  or (
    public.is_active_member(patient_id)
    and (caretaker_id is null or caretaker_id = public.current_user_id())
  )
)
with check (
  public.my_role(patient_id) = 'primary_caretaker'
  or (
    public.is_active_member(patient_id)
    and (caretaker_id is null or caretaker_id = public.current_user_id())
  )
);

-- ---------------------------------------------------------------------------
-- transfer_primary_caretaker: let the outgoing primary choose where they land
-- ---------------------------------------------------------------------------

-- The original (20260721010000) hardcoded the outgoing primary_caretaker to
-- 'caretaker'. That is the wrong default half the time: the common reason to
-- hand this role over is that you are stepping back from the day-to-day, and
-- being silently re-enrolled as a working caretaker is the opposite of what
-- was intended — with no way to fix it afterwards, since by then you're no
-- longer the one who can change roles.
--
-- The old two-argument function is dropped rather than kept alongside: an
-- overloaded name makes PostgREST's argument resolution ambiguous, and there
-- is no caller left that wants the hardcoded behaviour.
drop function if exists public.transfer_primary_caretaker(uuid, uuid);

create or replace function public.transfer_primary_caretaker(
  p_patient_id uuid,
  p_new_membership_id uuid,
  p_outgoing_role public.membership_role default 'caretaker'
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

  -- 'primary_caretaker' is excluded because there is exactly one per patient
  -- and the target is about to be it; allowing it here would leave two.
  if p_outgoing_role not in ('caretaker', 'family', 'family_admin') then
    raise exception 'Choose caretaker, family, or family_admin for your own role';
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
  set role = p_outgoing_role
  where patient_id = p_patient_id
    and user_id = v_caller_id
    and status = 'active';

  update public.patient_membership
  set role = 'primary_caretaker'
  where id = p_new_membership_id;
end;
$$;

revoke execute on function public.transfer_primary_caretaker(uuid, uuid, public.membership_role)
  from public, anon;
grant execute on function public.transfer_primary_caretaker(uuid, uuid, public.membership_role)
  to authenticated;
