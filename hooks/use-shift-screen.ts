import { useCallback, useEffect, useState } from 'react';

import { formatClock } from '@/lib/format-time';
import { supabase } from '@/lib/supabase';

export type Severity = 'low' | 'med' | 'high';

export type HandoffNote = {
  id: string;
  summary: string;
  created_at: string;
  author_name: string;
};

export type IssueFlag = {
  id: string;
  severity: Severity;
  description: string;
  raised_by_name: string;
};

export type LastKnownWell = {
  id: string;
  timestamp: string;
};

export type ActiveShift = {
  id: string;
  caretaker_id: string;
  caretaker_name: string;
  started_at: string;
};

// Activity logged during the current active shift, tracked client-side so
// the end-of-shift draft doesn't depend on timestamp columns the schema
// doesn't have on every table (issue_flag has no created_at, for instance).
type ShiftActivityEntry = { type: 'lkw'; at: string };

function buildDraftSummary(activity: ShiftActivityEntry[]): string {
  if (activity.length === 0) return 'No activity logged this shift.';
  const parts: string[] = [];
  const lkwEntries = activity.filter((a) => a.type === 'lkw');
  if (lkwEntries.length > 0) {
    const last = lkwEntries[lkwEntries.length - 1];
    parts.push(`Last known well marked at ${formatClock(last.at)}`);
  }
  return parts.join('; ') + '.';
}

export function useShiftScreen(patientId: string | null, userId: string | null) {
  const [loading, setLoading] = useState(true);
  const [handoffNote, setHandoffNote] = useState<HandoffNote | null>(null);
  const [openFlags, setOpenFlags] = useState<IssueFlag[]>([]);
  const [lastKnownWell, setLastKnownWell] = useState<LastKnownWell | null>(null);
  const [activeShift, setActiveShift] = useState<ActiveShift | null>(null);
  const [shiftActivity, setShiftActivity] = useState<ShiftActivityEntry[]>([]);

  const refreshHandoffNote = useCallback(async () => {
    if (!patientId) return;
    const { data } = await supabase
      .from('handoff_note')
      .select('id, summary, created_at, author:author_id(name)')
      .eq('patient_id', patientId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (data) {
      const author = Array.isArray(data.author) ? data.author[0] : data.author;
      setHandoffNote({
        id: data.id,
        summary: data.summary,
        created_at: data.created_at,
        author_name: author?.name ?? 'Unknown',
      });
    } else {
      setHandoffNote(null);
    }
  }, [patientId]);

  const refreshFlags = useCallback(async () => {
    if (!patientId) return;
    const { data } = await supabase
      .from('issue_flag')
      .select('id, severity, description, raised_by(name)')
      .eq('patient_id', patientId)
      .eq('status', 'open')
      .order('severity', { ascending: false });
    setOpenFlags(
      (data ?? []).map((f) => {
        const raisedBy = Array.isArray(f.raised_by) ? f.raised_by[0] : f.raised_by;
        return {
          id: f.id,
          severity: f.severity,
          description: f.description,
          raised_by_name: raisedBy?.name ?? 'Unknown',
        };
      })
    );
  }, [patientId]);

  const refreshLastKnownWell = useCallback(async () => {
    if (!patientId) return;
    const { data } = await supabase
      .from('intake_log')
      .select('id, timestamp')
      .eq('patient_id', patientId)
      .eq('type', 'last_known_well')
      .order('timestamp', { ascending: false })
      .limit(1)
      .maybeSingle();
    setLastKnownWell(data);
  }, [patientId]);

  const refreshActiveShift = useCallback(async () => {
    if (!patientId) return;
    const { data } = await supabase
      .from('shift')
      .select('id, caretaker_id, started_at, caretaker:caretaker_id(name)')
      .eq('patient_id', patientId)
      .is('ended_at', null)
      .order('started_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (data) {
      const caretaker = Array.isArray(data.caretaker) ? data.caretaker[0] : data.caretaker;
      setActiveShift({
        id: data.id,
        caretaker_id: data.caretaker_id,
        started_at: data.started_at,
        caretaker_name: caretaker?.name ?? 'Unknown',
      });
    } else {
      setActiveShift(null);
    }
  }, [patientId]);

  const refreshAll = useCallback(
    () =>
      Promise.all([
        refreshHandoffNote(),
        refreshFlags(),
        refreshLastKnownWell(),
        refreshActiveShift(),
      ]),
    [refreshHandoffNote, refreshFlags, refreshLastKnownWell, refreshActiveShift]
  );

  useEffect(() => {
    if (!patientId) return;
    setLoading(true);
    refreshAll().finally(() => setLoading(false));
  }, [patientId, refreshAll]);

  const startShift = useCallback(async () => {
    if (!patientId || !userId) return { error: 'Not ready yet' };
    const { error } = await supabase
      .from('shift')
      .insert({ patient_id: patientId, caretaker_id: userId });
    if (error) return { error: error.message };
    setShiftActivity([]);
    await refreshActiveShift();
    return { error: null };
  }, [patientId, userId, refreshActiveShift]);

  const logLastKnownWell = useCallback(async () => {
    if (!patientId || !userId) return { error: 'Not ready yet' };
    const { error } = await supabase
      .from('intake_log')
      .insert({ patient_id: patientId, logged_by: userId, type: 'last_known_well' });
    if (error) return { error: error.message };
    setShiftActivity((prev) => [...prev, { type: 'lkw', at: new Date().toISOString() }]);
    await refreshLastKnownWell();
    return { error: null };
  }, [patientId, userId, refreshLastKnownWell]);

  const draftHandoffSummary = useCallback(() => buildDraftSummary(shiftActivity), [shiftActivity]);

  const logIntake = useCallback(
    async (type: 'food' | 'fluid', amount: string) => {
      if (!patientId || !userId) return { error: 'Not ready yet' };
      const { error } = await supabase
        .from('intake_log')
        .insert({ patient_id: patientId, logged_by: userId, type, amount });
      return { error: error?.message ?? null };
    },
    [patientId, userId]
  );

  const raiseFlag = useCallback(
    async (severity: Severity, description: string) => {
      if (!patientId || !userId) return { error: 'Not ready yet' };
      const { error } = await supabase
        .from('issue_flag')
        .insert({ patient_id: patientId, raised_by: userId, severity, description });
      if (error) return { error: error.message };
      await refreshFlags();
      return { error: null };
    },
    [patientId, userId, refreshFlags]
  );

  const endShift = useCallback(
    async (summary: string) => {
      if (!patientId || !userId || !activeShift) return { error: 'No active shift' };
      const { error: noteError } = await supabase.from('handoff_note').insert({
        patient_id: patientId,
        shift_id: activeShift.id,
        author_id: userId,
        summary,
      });
      if (noteError) return { error: noteError.message };

      const { error: shiftError } = await supabase
        .from('shift')
        .update({ ended_at: new Date().toISOString() })
        .eq('id', activeShift.id);
      if (shiftError) return { error: shiftError.message };

      setShiftActivity([]);
      await Promise.all([refreshActiveShift(), refreshHandoffNote()]);
      return { error: null };
    },
    [patientId, userId, activeShift, refreshActiveShift, refreshHandoffNote]
  );

  return {
    loading,
    handoffNote,
    openFlags,
    lastKnownWell,
    activeShift,
    isMyShift: !!activeShift && !!userId && activeShift.caretaker_id === userId,
    startShift,
    endShift,
    logLastKnownWell,
    draftHandoffSummary,
    logIntake,
    raiseFlag,
  };
}
