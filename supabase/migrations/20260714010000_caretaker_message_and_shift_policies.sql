-- Caretaker permission corrections (supersedes parts of the role matrix
-- documented at the top of 20260714000000_initial_schema.sql):
--   - caretaker can now send messages, not just family/family_admin.
--   - caretaker can start their own shift (insert, caretaker_id = self) and
--     end it (update their own row). They cannot create or modify shifts for
--     any other caretaker_id.

-- ----- message ---------------------------------------------------------------
-- message_insert_senders is redefined (same name) to add 'caretaker' to the
-- set of roles allowed to send.

drop policy "message_insert_senders" on public.message;

create policy "message_insert_senders" on public.message
for insert to authenticated
with check (
  sender_id = public.current_user_id()
  and public.my_role(patient_id) in ('primary_caretaker', 'caretaker', 'family', 'family_admin')
);

-- ----- shift -------------------------------------------------------------------
-- New, additive policies alongside the existing primary_caretaker-only ones.
-- A caretaker may only insert/update a shift row where caretaker_id is
-- themselves, so they can start/end their own shift but cannot touch anyone
-- else's.

create policy "shift_insert_caretaker_self" on public.shift
for insert to authenticated
with check (
  public.my_role(patient_id) = 'caretaker'
  and caretaker_id = public.current_user_id()
);

create policy "shift_update_caretaker_self" on public.shift
for update to authenticated
using (
  public.my_role(patient_id) = 'caretaker'
  and caretaker_id = public.current_user_id()
)
with check (
  public.my_role(patient_id) = 'caretaker'
  and caretaker_id = public.current_user_id()
);
