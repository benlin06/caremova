-- Scheduled (future) shifts, for the Shift Calendar tab.
--
-- The existing `shift` table is deliberately NOT reused. A `shift` row means
-- "this caretaker is on duty right now" (ended_at null) or "was on duty"
-- (ended_at set) — started_at defaults to now(), the Shift screen derives a
-- live timer from it, notifications fire off long-running ones, and
-- handoff_note hangs off it. There is no state in that table for "nobody has
-- done this yet, and maybe nobody has agreed to". Writing future rows into
-- it would make every "who's on shift" query wrong.
--
-- So a scheduled_shift is a separate, much simpler thing: a time window on
-- a patient's calendar that is either claimed by exactly one caretaker or
-- open for someone to claim. It never becomes a `shift` row automatically —
-- the caretaker still presses Start Shift when they actually arrive, which
-- keeps the record of what happened honest and independent of what was
-- planned.
--
-- caretaker_id null == an open slot. `on delete set null` means a removed
-- user's future slots reopen rather than vanish, which is the useful
-- outcome for whoever has to re-cover them.
--
-- Recurring schedules are intentionally out of scope: this is one row per
-- planned window.

create table public.scheduled_shift (
  id           uuid primary key default gen_random_uuid(),
  patient_id   uuid not null references public.patient (id) on delete cascade,
  caretaker_id uuid references public."user" (id) on delete set null,
  starts_at    timestamptz not null,
  ends_at      timestamptz not null,
  note         text,
  created_by   uuid references public."user" (id) on delete set null,
  created_at   timestamptz not null default now(),
  constraint scheduled_shift_ends_after_starts check (ends_at > starts_at)
);

-- Every read is "this patient's slots, in this date window, in time order".
create index scheduled_shift_patient_starts_idx
  on public.scheduled_shift (patient_id, starts_at);

alter table public.scheduled_shift enable row level security;

-- Read: any active member. Family roles never work shifts but the whole
-- point of the calendar is that they can see who's covering when.
create policy "scheduled_shift_select_members" on public.scheduled_shift
for select to authenticated
using (public.is_active_member(patient_id));

-- Create: primary_caretaker can post a slot for anyone (or leave it open);
-- a caretaker can post one for themselves or leave it open for the team.
-- Neither can assign a slot to some *other* caretaker unless they're
-- primary — signing a colleague up without asking is exactly the thing this
-- calendar is meant to replace.
create policy "scheduled_shift_insert_carers" on public.scheduled_shift
for insert to authenticated
with check (
  created_by = public.current_user_id()
  and (
    public.my_role(patient_id) = 'primary_caretaker'
    or (
      public.my_role(patient_id) = 'caretaker'
      and (caretaker_id is null or caretaker_id = public.current_user_id())
    )
  )
);

-- Claim / release / edit. A caretaker may only touch a slot that is
-- currently open or already theirs (USING), and may only leave it open or
-- assigned to themselves (WITH CHECK) — so "claim an open slot" and "drop
-- the one I claimed" both work, while taking a slot off a colleague does
-- not. primary_caretaker is unrestricted, as everywhere else.
create policy "scheduled_shift_update_carers" on public.scheduled_shift
for update to authenticated
using (
  public.my_role(patient_id) = 'primary_caretaker'
  or (
    public.my_role(patient_id) = 'caretaker'
    and (caretaker_id is null or caretaker_id = public.current_user_id())
  )
)
with check (
  public.my_role(patient_id) = 'primary_caretaker'
  or (
    public.my_role(patient_id) = 'caretaker'
    and (caretaker_id is null or caretaker_id = public.current_user_id())
  )
);

-- Delete: primary_caretaker on anything, a caretaker only on slots they
-- created themselves (cancelling their own posting, not the team's rota).
create policy "scheduled_shift_delete_carers" on public.scheduled_shift
for delete to authenticated
using (
  public.my_role(patient_id) = 'primary_caretaker'
  or (
    public.my_role(patient_id) = 'caretaker'
    and created_by = public.current_user_id()
  )
);
