import { supabase } from '@/lib/supabase';

export type ConflictSlot = {
  id: string;
  startsAt: string;
  endsAt: string;
  patientName: string | null;
};

type ConflictRow = {
  id: string;
  starts_at: string;
  ends_at: string;
  patient: { name: string } | { name: string }[] | null;
};

// Slots this caretaker has already claimed that overlap the window they're
// about to claim. A warning, never a block: double-booking is sometimes
// deliberate (two patients in the same building, a slot they intend to
// release once someone else picks it up), and the app has no standing to
// overrule that. What it can do is make sure the clash was noticed, because
// the calendar's week grid shows one patient at a time and hides exactly
// this.
//
// Not scoped to a patient on purpose — the conflict that actually strands a
// family is the one across two care teams, and that's the one a
// patient-scoped query would never see. RLS keeps the result to teams this
// user is on, which is the same set they could have claimed slots in.
//
// Half-open comparison (starts before mine ends AND ends after mine starts):
// a slot that ends exactly when the next begins is a handoff, not a clash.
export async function findClaimConflicts(
  userId: string,
  slot: { id?: string; startsAt: string; endsAt: string }
): Promise<ConflictSlot[]> {
  let query = supabase
    .from('scheduled_shift')
    .select('id, starts_at, ends_at, patient:patient_id(name)')
    .eq('caretaker_id', userId)
    .lt('starts_at', slot.endsAt)
    .gt('ends_at', slot.startsAt)
    .order('starts_at', { ascending: true });

  if (slot.id) query = query.neq('id', slot.id);

  const { data, error } = await query;
  // A failed conflict check must not stand between a caretaker and a shift
  // they're trying to pick up — the claim itself is what matters, and RLS
  // still governs it. Silently claiming is the right failure here.
  if (error) return [];

  return ((data as ConflictRow[] | null) ?? []).map((row) => {
    const patient = Array.isArray(row.patient) ? row.patient[0] : row.patient;
    return {
      id: row.id,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      patientName: patient?.name ?? null,
    };
  });
}
