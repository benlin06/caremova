import type { MembershipRole } from '@/hooks/use-care-team';

// Shared with patient-profile-screen, care-team-strip, invite-sheet, and
// the pending/my-invites screens — previously duplicated per-file.
export const ROLE_LABEL: Record<MembershipRole, string> = {
  primary_caretaker: 'Primary Caretaker',
  caretaker: 'Caretaker',
  family: 'Family',
  family_admin: 'Family Admin',
};

// Roles an inviter is allowed to assign, per membership_insert_invite's
// RLS check (20260714000000_initial_schema.sql): a primary_caretaker may
// invite caretaker/family/family_admin (never another primary_caretaker —
// there's exactly one per patient, set at creation via create_patient());
// a family_admin may only invite 'family'. Anyone else has no invite
// authority and shouldn't see the invite screen at all.
export function assignableRoles(myRole: MembershipRole | null): MembershipRole[] {
  if (myRole === 'primary_caretaker') return ['caretaker', 'family', 'family_admin'];
  if (myRole === 'family_admin') return ['family'];
  return [];
}

// Mirrors membership_delete's USING clause
// (20260811010000_family_admin_remove_member.sql) so the UI only offers a
// Remove control where the delete would actually land. RLS is what enforces
// it; this is what stops the app from showing a button that silently does
// nothing.
//
// Note the asymmetry with assignableRoles above, which is the whole point of
// that migration: a family_admin can remove a caretaker but can never invite
// one back. Removing someone in an emergency and hiring someone are
// different decisions, and only the second one is the primary caretaker's
// alone.
export function canRemoveMember(
  myRole: MembershipRole | null,
  target: { role: MembershipRole; userId: string },
  myUserId: string
): boolean {
  // Removing yourself is "Leave Care Team" (leave_care_team()), which marks
  // the row revoked instead of deleting it, so the roster keeps its history.
  if (target.userId === myUserId) return false;
  if (myRole === 'primary_caretaker') return true;
  if (myRole === 'family_admin') return target.role !== 'primary_caretaker';
  return false;
}
