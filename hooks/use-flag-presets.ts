import { useCallback, useEffect, useState } from 'react';

import type { Severity } from '@/hooks/use-shift-screen';
import { supabase } from '@/lib/supabase';

export type FlagPreset = {
  id: string;
  label: string;
  // The text a raised flag gets. Falls back to the label when the preset
  // carries no separate description of its own.
  description: string;
  // The stored value before that fallback is applied — the edit form needs
  // to show an empty description field rather than the label echoed back
  // into it, which would silently turn the fallback into real data.
  rawDescription: string | null;
  // Severity the raised flag gets, set per-preset by the primary_caretaker
  // (20260810000000_flag_preset_severity.sql). Used verbatim by the Check-In
  // flow rather than being re-derived from the check-in status — see
  // components/shift/shift-control.tsx.
  severity: Severity;
};

type FlagPresetRow = {
  id: string;
  label: string;
  description: string | null;
  severity: Severity;
  sort_order: number;
};

// The severity a new preset starts on, matching the column default. 'med'
// rather than 'low' because that's what every preset-raised flag used to get
// before severity was configurable.
export const DEFAULT_PRESET_SEVERITY: Severity = 'med';

// Patient-specific quick-flag presets (Part B #6). Readable by any active
// member (they use them when raising a flag); writes are primary_caretaker
// only, enforced by RLS in 20260724040000_patient_flag_preset.sql — the
// mutations here surface that error rather than gating in the client.
export function useFlagPresets(patientId: string | null) {
  const [presets, setPresets] = useState<FlagPreset[]>([]);
  const [loading, setLoading] = useState(true);

  const refetch = useCallback(async () => {
    if (!patientId) {
      setPresets([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data } = await supabase
      .from('patient_flag_preset')
      .select('id, label, description, severity, sort_order')
      .eq('patient_id', patientId)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });
    setPresets(
      ((data as FlagPresetRow[] | null) ?? []).map((row) => ({
        id: row.id,
        label: row.label,
        description: row.description?.trim() || row.label,
        rawDescription: row.description,
        severity: row.severity ?? DEFAULT_PRESET_SEVERITY,
      }))
    );
    setLoading(false);
  }, [patientId]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const addPreset = useCallback(
    async (label: string, description: string | null, severity: Severity) => {
      if (!patientId) return { error: 'Not ready yet' };
      const trimmedLabel = label.trim();
      if (!trimmedLabel) return { error: 'Label is required' };
      const { error } = await supabase.from('patient_flag_preset').insert({
        patient_id: patientId,
        label: trimmedLabel,
        description: description?.trim() || null,
        severity,
        sort_order: presets.length,
      });
      if (error) return { error: error.message };
      await refetch();
      return { error: null };
    },
    [patientId, presets.length, refetch]
  );

  // Rename / retext / re-severity a preset in place. Editing rather than
  // delete-and-recreate keeps the row id, so the sort order it was given
  // survives and flags already raised from it stay unremarkable.
  const updatePreset = useCallback(
    async (id: string, label: string, description: string | null, severity: Severity) => {
      const trimmedLabel = label.trim();
      if (!trimmedLabel) return { error: 'Label is required' };
      const { error } = await supabase
        .from('patient_flag_preset')
        .update({ label: trimmedLabel, description: description?.trim() || null, severity })
        .eq('id', id);
      if (error) return { error: error.message };
      await refetch();
      return { error: null };
    },
    [refetch]
  );

  const deletePreset = useCallback(
    async (id: string) => {
      const { error } = await supabase.from('patient_flag_preset').delete().eq('id', id);
      if (error) return { error: error.message };
      await refetch();
      return { error: null };
    },
    [refetch]
  );

  return { presets, loading, refetch, addPreset, updatePreset, deletePreset };
}
