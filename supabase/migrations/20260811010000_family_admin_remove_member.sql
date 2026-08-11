-- Let a family_admin remove someone from the care team, without letting them
-- add anyone back.
--
-- Hiring and firing are not the same decision. Bringing a caretaker onto a
-- team is a considered choice about who has access to the patient, and it
-- stays with the primary_caretaker (membership_insert_invite is unchanged
-- below: family_admin may still only invite 'family'). Getting someone *off*
-- the team is often urgent and often happens exactly when the
-- primary_caretaker is unreachable — a caretaker is fired, or a family
-- member discovers something that means access should stop today. Before
-- this, a family_admin could only remove other 'family' rows, so the answer
-- to "the caretaker was dismissed this morning" was "wait for the primary
-- caretaker".
--
-- What a family_admin may now delete: any active or pending membership on
-- their patient except
--
--   * the primary_caretaker's — removing them would orphan the team, the
--     same invariant create_patient() and leave_care_team() enforce from
--     their own directions (20260811000000, 20260721000000);
--   * their own — leaving is leave_care_team()'s job, which marks the row
--     'revoked' rather than deleting it, so the history of who was on the
--     team survives.
--
-- Removing another family_admin is allowed. The alternative is a pair of
-- family_admins who can each remove caretakers but not each other, which
-- turns any disagreement into a standoff nobody but the primary_caretaker
-- can break — and the primary_caretaker is exactly who is missing in the
-- case this policy exists for.
--
-- Note what this deliberately does NOT do: membership_update is untouched,
-- so a family_admin still cannot change anyone's role (their WITH CHECK
-- pins them to role = 'family'). Combined with the unchanged insert policy,
-- a family_admin has no path to putting a caretaker on the team — not by
-- inviting one, not by promoting a family member into one, and not by
-- removing a caretaker and re-adding them. Removal is one-way for them,
-- which is the point.

drop policy if exists "membership_delete" on public.patient_membership;

create policy "membership_delete" on public.patient_membership
for delete to authenticated
using (
  public.my_role(patient_id) = 'primary_caretaker'
  or (
    public.my_role(patient_id) = 'family_admin'
    and role <> 'primary_caretaker'
    and user_id <> public.current_user_id()
  )
);
