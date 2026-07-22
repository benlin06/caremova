import { useCallback, useEffect, useState } from 'react';

import { supabase } from '@/lib/supabase';

// Just "is the signed-in user currently on shift for this patient" — used by
// the Profile tab's patient switcher (Part A #4) to warn before switching
// away from a patient mid-shift, without pulling in everything
// use-shift-screen.ts also tracks (handoff note, flags, today's activity…).
export function useMyActiveShift(patientId: string | null, userId: string | null) {
  const [hasActiveShift, setHasActiveShift] = useState(false);

  const refetch = useCallback(async () => {
    if (!patientId || !userId) {
      setHasActiveShift(false);
      return;
    }
    const { data } = await supabase
      .from('shift')
      .select('id')
      .eq('patient_id', patientId)
      .eq('caretaker_id', userId)
      .is('ended_at', null)
      .limit(1)
      .maybeSingle();
    setHasActiveShift(!!data);
  }, [patientId, userId]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  return { hasActiveShift, refetch };
}
