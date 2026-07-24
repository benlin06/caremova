-- Message read receipts (Part B #5).
--
-- message.read_by (jsonb array of public."user".id strings) already exists
-- (see 20260714000000_initial_schema.sql) but was unused. Marking a message
-- read appends the reader's user id to that array.
--
-- This has to go through a SECURITY DEFINER RPC rather than a client UPDATE:
-- message_update_primary only lets a primary_caretaker UPDATE message rows,
-- so a caretaker/family member viewing the thread could never record their
-- own read receipt with a direct update. The RPC appends the caller's id to
-- read_by for every message they can already see (active member of the
-- patient) that they didn't send and haven't already marked — atomically,
-- so concurrent readers don't clobber each other's entries.

create or replace function public.mark_messages_read(p_patient_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := public.current_user_id();
begin
  if v_user_id is null or not public.is_active_member(p_patient_id) then
    return;
  end if;

  update public.message
  set read_by = read_by || to_jsonb(v_user_id::text)
  where patient_id = p_patient_id
    and sender_id <> v_user_id
    and not (read_by @> to_jsonb(v_user_id::text));
end;
$$;

revoke execute on function public.mark_messages_read(uuid) from public, anon;
grant execute on function public.mark_messages_read(uuid) to authenticated;
