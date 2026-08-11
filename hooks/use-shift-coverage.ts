import { useCallback, useEffect, useState } from 'react';

import { supabase } from '@/lib/supabase';

// How far ahead an unclaimed slot counts as "needs cover soon". Two days is
// long enough that someone can still rearrange their week around it, and
// short enough that the Shift screen isn't permanently wearing a warning
// about a gap three weeks out.
const OPEN_SLOT_HORIZON_HOURS = 48;

// How early a caretaker can start a shift off the back of a claimed slot.
// People arrive before the hour they're rostered for; making them wait for
// the clock (or hunt for the Start Shift button with no context) is worse
// than accepting a shift that starts a few minutes early.
const START_EARLY_MINUTES = 60;

export type CoverageSlot = {
  id: string;
  startsAt: string;
  endsAt: string;
  note: string | null;
};

type CoverageRow = {
  id: string;
  caretaker_id: string | null;
  starts_at: string;
  ends_at: string;
  note: string | null;
};

// The calendar's two facts that matter on the Shift screen, which is where
// caretakers actually are:
//
//   1. an open slot nobody has claimed is invisible if it only ever lives on
//      the Calendar tab — the people who could cover it aren't looking there;
//   2. a slot you *have* claimed should be one tap from the shift it stands
//      for, rather than a plan on one screen and a Start Shift button on
//      another with nothing connecting them.
//
// Deliberately a separate, narrow query from useScheduledShifts (which is
// week-windowed for the calendar grid): this one is anchored to "now", not
// to whichever week is on screen.
export function useShiftCoverage(patientId: string | null, userId: string | null) {
  const [openSoon, setOpenSoon] = useState<CoverageSlot[]>([]);
  const [myCurrentSlot, setMyCurrentSlot] = useState<CoverageSlot | null>(null);

  const refetch = useCallback(async () => {
    if (!patientId || !userId) {
      setOpenSoon([]);
      setMyCurrentSlot(null);
      return;
    }
    const now = Date.now();
    const horizonIso = new Date(now + OPEN_SLOT_HORIZON_HOURS * 3600_000).toISOString();
    const nowIso = new Date(now).toISOString();

    const { data } = await supabase
      .from('scheduled_shift')
      .select('id, caretaker_id, starts_at, ends_at, note')
      .eq('patient_id', patientId)
      // Still-relevant slots only: anything that has already finished is
      // history, and anything past the horizon isn't urgent yet.
      .gt('ends_at', nowIso)
      .lt('starts_at', horizonIso)
      .order('starts_at', { ascending: true });

    const rows = (data as CoverageRow[] | null) ?? [];
    const toSlot = (row: CoverageRow): CoverageSlot => ({
      id: row.id,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      note: row.note,
    });

    setOpenSoon(rows.filter((row) => !row.caretaker_id).map(toSlot));

    // "The slot I'm on (or about to be on)" — first match wins because the
    // rows are already in start order, so an overlapping pair resolves to
    // the one that started earlier, which is the one being worked.
    const startWindow = now + START_EARLY_MINUTES * 60_000;
    const mine = rows.find(
      (row) => row.caretaker_id === userId && new Date(row.starts_at).getTime() <= startWindow
    );
    setMyCurrentSlot(mine ? toSlot(mine) : null);
  }, [patientId, userId]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  // Same write as the Calendar tab's Claim button, so a slot picked up from
  // here is indistinguishable from one picked up there. scheduled_shift_
  // update_carers is what actually decides whether it lands — including the
  // race where two caretakers tap Claim on the same open slot, which the
  // second one loses because the row is no longer open by the time their
  // update evaluates.
  const claimSlot = useCallback(
    async (slotId: string) => {
      if (!userId) return { error: 'Not ready yet' };
      const { error, count } = await supabase
        .from('scheduled_shift')
        .update({ caretaker_id: userId }, { count: 'exact' })
        .eq('id', slotId)
        .is('caretaker_id', null);
      if (error) return { error: error.message };
      if (count === 0) return { error: 'Someone else just claimed that shift.' };
      await refetch();
      return { error: null };
    },
    [userId, refetch]
  );

  return { openSoon, myCurrentSlot, refetch, claimSlot };
}
