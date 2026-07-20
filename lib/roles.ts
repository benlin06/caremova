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
