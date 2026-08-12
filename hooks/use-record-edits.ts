import { useCallback, useEffect, useRef, useState } from 'react';

import { supabase } from '@/lib/supabase';
import { PERSON_FIELDS, type RecordEdit, type RecordEditChange } from '@/lib/record-edit';

// The audit trail for one patient: every correction and deletion the database
// captured, newest first. Read-only by construction — public.record_edit has
// no insert/update/delete policy and its rows are written by triggers (see
// 20260812000000_record_edit_audit_trail.sql), so there is nothing here but a
// fetch.

// A page of history, not the whole thing: a busy care team generates hundreds
// of these over a year and the screen shows the recent past. Older entries
// stay in the table for anyone querying it directly.
const EDIT_PAGE_SIZE = 200;

// PostgREST's answer when the table isn't in the schema cache — i.e. the
// migration hasn't been run yet. Worth its own sentence rather than showing
// the raw error, since it's the one failure a person can actually fix.
const MISSING_TABLE_CODES = new Set(['PGRST205', '42P01']);

export const AUDIT_NOT_INSTALLED =
  'Edit history isn’t switched on for this database yet — the record_edit migration hasn’t been applied.';

type RecordEditRow = {
  id: string;
  entity: string;
  record_id: string;
  action: string;
  label: string | null;
  changes: RecordEditChange[] | null;
  edited_at: string;
  editor: { id: string; name: string } | { id: string; name: string }[] | null;
};

export function useRecordEdits(patientId: string | null) {
  const [edits, setEdits] = useState<RecordEdit[]>([]);
  // Names for the user ids that appear *inside* the change payloads (a
  // reassigned shift, a claimed slot, a resolved flag). The trigger stores
  // ids, and the join above only covers the editor, so these are looked up in
  // one extra query rather than left as uuids on screen.
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const hasLoaded = useRef(false);

  const refetch = useCallback(async () => {
    if (!patientId) {
      setLoading(false);
      return;
    }
    if (!hasLoaded.current) setLoading(true);

    const { data, error: fetchError } = await supabase
      .from('record_edit')
      .select('id, entity, record_id, action, label, changes, edited_at, editor:edited_by(id, name)')
      .eq('patient_id', patientId)
      .order('edited_at', { ascending: false })
      .limit(EDIT_PAGE_SIZE);

    if (fetchError) {
      setError(MISSING_TABLE_CODES.has(fetchError.code ?? '') ? AUDIT_NOT_INSTALLED : fetchError.message);
      setEdits([]);
      hasLoaded.current = true;
      setLoading(false);
      return;
    }

    const rows = (data as RecordEditRow[] | null) ?? [];
    // Names already known from the editor join, so a change like
    // "Claimed by: — → Ben" costs no extra lookup when Ben made it himself.
    const knownNames = new Map<string, string>();
    const mapped: RecordEdit[] = rows.map((row) => {
      const editor = Array.isArray(row.editor) ? row.editor[0] : row.editor;
      if (editor?.id) knownNames.set(editor.id, editor.name);
      return {
        id: row.id,
        entity: row.entity,
        recordId: row.record_id,
        action: row.action === 'delete' ? 'delete' : 'update',
        label: row.label,
        changes: row.changes ?? [],
        editorName: editor?.name ?? 'Unknown',
        editedAt: row.edited_at,
      };
    });

    const referencedIds = new Set<string>();
    for (const edit of mapped) {
      for (const change of edit.changes) {
        if (!PERSON_FIELDS.has(change.field)) continue;
        for (const value of [change.before, change.after]) {
          if (typeof value === 'string' && value && !knownNames.has(value)) referencedIds.add(value);
        }
      }
    }

    const nextNames = new Map(knownNames);
    if (referencedIds.size > 0) {
      const { data: users } = await supabase
        .from('user')
        .select('id, name')
        .in('id', [...referencedIds]);
      for (const user of users ?? []) nextNames.set(user.id, user.name);
    }

    setNames(nextNames);
    setEdits(mapped);
    setError(null);
    hasLoaded.current = true;
    setLoading(false);
  }, [patientId]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  return { edits, names, loading, error, refetch };
}
