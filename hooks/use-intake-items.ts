import { useCallback, useEffect, useState } from 'react';

import { supabase } from '@/lib/supabase';

// Same shape and reasoning as use-activity-names.ts: scan a generous window
// of recent rows so something logged a couple of dozen entries ago still
// resurfaces, but surface only a short row of chips.
const SCAN_LIMIT = 60;
const SUGGESTION_LIMIT = 6;

// Quick-select suggestions for the food/fluid item field, built from what
// this patient has actually been eating and drinking. Nothing here is
// authoritative — the field stays free text, and a new item becomes a
// suggestion next time by virtue of having been logged once.
export function useIntakeItems(patientId: string | null) {
  const [items, setItems] = useState<string[]>([]);

  const refetch = useCallback(async () => {
    if (!patientId) {
      setItems([]);
      return;
    }
    const { data } = await supabase
      .from('intake_log')
      .select('item, timestamp')
      .eq('patient_id', patientId)
      .in('type', ['food', 'fluid'])
      .not('item', 'is', null)
      .order('timestamp', { ascending: false })
      .limit(SCAN_LIMIT);

    // Most-recently-used first, deduped case-insensitively — the newest
    // spelling wins, since that's the one the caretaker last chose to type.
    const seen = new Set<string>();
    const unique: string[] = [];
    for (const row of data ?? []) {
      const name = (row.item as string | null)?.trim();
      if (!name) continue;
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      unique.push(name);
      if (unique.length === SUGGESTION_LIMIT) break;
    }
    setItems(unique);
  }, [patientId]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  return { items, refetch };
}
