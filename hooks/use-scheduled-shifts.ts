import { useCallback, useEffect, useState } from 'react';

import { supabase } from '@/lib/supabase';

// One planned window on the patient's calendar. caretakerId null means the
// slot is open for anyone on the care team to claim — see
// supabase/migrations/20260810020000_scheduled_shift.sql for why this is a
// separate table from `shift` (which only ever means "happening now" or
// "already happened").
export type ScheduledShift = {
  id: string;
  caretakerId: string | null;
  caretakerName: string | null;
  startsAt: string;
  endsAt: string;
  note: string | null;
  createdBy: string | null;
};

type ScheduledShiftRow = {
  id: string;
  caretaker_id: string | null;
  starts_at: string;
  ends_at: string;
  note: string | null;
  created_by: string | null;
  caretaker: { name: string } | { name: string }[] | null;
};

export type NewScheduledShift = {
  startsAt: string;
  endsAt: string;
  note: string | null;
  // Whether to claim the slot on creation, or post it open for the team.
  claim: boolean;
};

function mapRow(row: ScheduledShiftRow): ScheduledShift {
  const caretaker = Array.isArray(row.caretaker) ? row.caretaker[0] : row.caretaker;
  return {
    id: row.id,
    caretakerId: row.caretaker_id,
    caretakerName: row.caretaker_id ? caretaker?.name ?? 'Unknown' : null,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    note: row.note,
    createdBy: row.created_by,
  };
}

// Scheduled shifts for one patient inside a date window (the visible week).
// The window is passed as ISO strings so the caller owns "which week am I
// looking at" and this hook stays a plain fetch-and-mutate.
export function useScheduledShifts(
  patientId: string | null,
  userId: string | null,
  rangeStartIso: string,
  rangeEndIso: string
) {
  const [shifts, setShifts] = useState<ScheduledShift[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    if (!patientId) {
      setShifts([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error: fetchError } = await supabase
      .from('scheduled_shift')
      .select('id, caretaker_id, starts_at, ends_at, note, created_by, caretaker:caretaker_id(name)')
      .eq('patient_id', patientId)
      // Overlap, not containment: a slot that starts before the window and
      // ends inside it is still part of this week as far as the person
      // reading the calendar is concerned.
      .lt('starts_at', rangeEndIso)
      .gt('ends_at', rangeStartIso)
      .order('starts_at', { ascending: true });
    if (fetchError) {
      setError(fetchError.message);
      setLoading(false);
      return;
    }
    setError(null);
    setShifts(((data as ScheduledShiftRow[] | null) ?? []).map(mapRow));
    setLoading(false);
  }, [patientId, rangeStartIso, rangeEndIso]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const addShift = useCallback(
    async ({ startsAt, endsAt, note, claim }: NewScheduledShift) => {
      if (!patientId || !userId) return { error: 'Not ready yet' };
      if (new Date(endsAt).getTime() <= new Date(startsAt).getTime()) {
        return { error: 'The end time has to be after the start time.' };
      }
      const { error: insertError } = await supabase.from('scheduled_shift').insert({
        patient_id: patientId,
        caretaker_id: claim ? userId : null,
        starts_at: startsAt,
        ends_at: endsAt,
        note: note?.trim() || null,
        created_by: userId,
      });
      if (insertError) return { error: insertError.message };
      await refetch();
      return { error: null };
    },
    [patientId, userId, refetch]
  );

  // Claiming and releasing are the same write with a different value, and
  // RLS (scheduled_shift_update_carers) is what actually stops a caretaker
  // from claiming a slot out from under a colleague — the client just asks.
  const setClaim = useCallback(
    async (id: string, claimed: boolean) => {
      if (!userId) return { error: 'Not ready yet' };
      const { error: updateError, count } = await supabase
        .from('scheduled_shift')
        .update({ caretaker_id: claimed ? userId : null }, { count: 'exact' })
        .eq('id', id);
      if (updateError) return { error: updateError.message };
      // An update RLS refuses is a successful no-op, not an error, so the
      // row count is the only way to tell "claimed" from "someone beat me to
      // it" — two caretakers tapping Claim on the same open slot is exactly
      // the case this calendar invites.
      if (count === 0) {
        await refetch();
        return { error: claimed ? 'Someone else just claimed that shift.' : "That shift isn't yours to release." };
      }
      await refetch();
      return { error: null };
    },
    [userId, refetch]
  );

  const deleteShift = useCallback(
    async (id: string) => {
      const { error: deleteError } = await supabase.from('scheduled_shift').delete().eq('id', id);
      if (deleteError) return { error: deleteError.message };
      await refetch();
      return { error: null };
    },
    [refetch]
  );

  return { shifts, loading, error, refetch, addShift, setClaim, deleteShift };
}
