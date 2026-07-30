import { useCallback, useEffect, useState } from 'react';

import { supabase } from '@/lib/supabase';

// How many recent activity rows to scan for distinct names, and how many
// suggestions to surface. The scan window is generous so a name used a
// couple of dozen entries ago still resurfaces, while the chip row stays
// short enough to read at a glance (the flag-preset row it mirrors is
// similarly small).
const SCAN_LIMIT = 60;
const SUGGESTION_LIMIT = 6;

// Quick-select suggestions for the activity name field, built from what
// this patient has actually been logged doing rather than a separately
// managed list (contrast use-flag-presets.ts, whose presets a
// primary_caretaker curates by hand). Nothing here is authoritative — the
// name field stays free text, and a brand-new name simply becomes a
// suggestion next time.
export function useActivityNames(patientId: string | null) {
  const [names, setNames] = useState<string[]>([]);

  const refetch = useCallback(async () => {
    if (!patientId) {
      setNames([]);
      return;
    }
    const { data } = await supabase
      .from('intake_log')
      .select('amount, timestamp')
      .eq('patient_id', patientId)
      .eq('type', 'activity')
      .not('amount', 'is', null)
      .order('timestamp', { ascending: false })
      .limit(SCAN_LIMIT);

    // Most-recently-used first, deduped case-insensitively so "walk" and
    // "Walk" don't both take up a chip — the newest spelling wins, since
    // that's the one the caretaker last chose to type.
    const seen = new Set<string>();
    const unique: string[] = [];
    for (const row of data ?? []) {
      const name = (row.amount as string | null)?.trim();
      if (!name) continue;
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      unique.push(name);
      if (unique.length === SUGGESTION_LIMIT) break;
    }
    setNames(unique);
  }, [patientId]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  return { names, refetch };
}
