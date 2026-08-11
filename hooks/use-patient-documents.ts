import { useCallback, useEffect, useRef, useState } from 'react';

import { pickDocument, readDocumentBody, storageKey } from '@/lib/documents';
import { supabase } from '@/lib/supabase';

export const DOCUMENT_BUCKET = 'patient-documents';

// How long a download link stays good for. Short on purpose: the link is
// handed to the OS browser and lands in history, and the bucket is private
// precisely so a leaked URL isn't permanent access.
const SIGNED_URL_TTL_SECONDS = 60;

export type PatientDocument = {
  id: string;
  name: string;
  storagePath: string;
  mimeType: string | null;
  sizeBytes: number | null;
  uploadedAt: string;
  uploadedByName: string;
};

type DocumentRow = {
  id: string;
  name: string;
  storage_path: string;
  mime_type: string | null;
  size_bytes: number | null;
  uploaded_at: string;
  uploader: { name: string } | { name: string }[] | null;
};

// Postgres and storage report a blocked write in their own dialects, and
// neither sentence means anything to a caretaker. Everything else is passed
// through verbatim — a real failure should say what it was.
function permissionMessage(raw: string | undefined, fallback: string): string {
  if (!raw) return fallback;
  const lowered = raw.toLowerCase();
  if (
    lowered.includes('row-level security') ||
    lowered.includes('violates row level security') ||
    lowered.includes('unauthorized') ||
    lowered.includes('403')
  ) {
    return fallback;
  }
  return raw;
}

// Documents attached to a patient's profile — see
// 20260811030000_patient_document.sql, which is where the three-way
// permission split actually lives. The gating in the UI mirrors it so that
// nobody is shown a control that would fail, but this hook never assumes it
// got the gating right: every mutation below reports what the database
// actually did.
export function usePatientDocuments(patientId: string | null, userId: string | null) {
  const [documents, setDocuments] = useState<PatientDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refetch = useCallback(async () => {
    if (!patientId) {
      setDocuments([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data } = await supabase
      .from('patient_document')
      .select(
        'id, name, storage_path, mime_type, size_bytes, uploaded_at, uploader:uploaded_by(name)'
      )
      .eq('patient_id', patientId)
      .order('uploaded_at', { ascending: false });
    if (!mountedRef.current) return;
    setDocuments(
      ((data as DocumentRow[] | null) ?? []).map((row) => {
        const uploader = Array.isArray(row.uploader) ? row.uploader[0] : row.uploader;
        return {
          id: row.id,
          name: row.name,
          storagePath: row.storage_path,
          mimeType: row.mime_type,
          sizeBytes: row.size_bytes,
          uploadedAt: row.uploaded_at,
          // Null when the uploader's account has since been deleted
          // (uploaded_by is on delete set null) — the document outlives them.
          uploadedByName: uploader?.name ?? 'Unknown',
        };
      })
    );
    setLoading(false);
  }, [patientId]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  // Opens the picker, uploads, and files the metadata row. Returns
  // { canceled: true } when the user backed out of the picker, so the caller
  // can stay silent instead of reporting a non-event.
  const uploadDocument = useCallback(async (): Promise<{
    error: string | null;
    canceled?: boolean;
    name?: string;
  }> => {
    if (!patientId || !userId) return { error: 'Not ready yet' };

    const { document, error: pickError } = await pickDocument();
    if (pickError) return { error: pickError };
    if (!document) return { error: null, canceled: true };

    setUploading(true);
    try {
      const body = await readDocumentBody(document);
      const path = storageKey(patientId, document.name);

      const { error: uploadError } = await supabase.storage
        .from(DOCUMENT_BUCKET)
        .upload(path, body, { contentType: document.mimeType, upsert: false });
      if (uploadError) {
        return {
          error: permissionMessage(
            uploadError.message,
            'You don’t have permission to upload documents for this patient.'
          ),
        };
      }

      const { error: insertError } = await supabase.from('patient_document').insert({
        patient_id: patientId,
        name: document.name,
        storage_path: path,
        mime_type: document.mimeType,
        size_bytes: document.size,
        uploaded_by: userId,
      });
      if (insertError) {
        // The bytes are already up but nothing points at them. Take them
        // back down rather than leaving an object no screen can reach.
        await supabase.storage.from(DOCUMENT_BUCKET).remove([path]);
        return {
          error: permissionMessage(
            insertError.message,
            'You don’t have permission to upload documents for this patient.'
          ),
        };
      }

      await refetch();
      return { error: null, name: document.name };
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'Upload failed' };
    } finally {
      if (mountedRef.current) setUploading(false);
    }
  }, [patientId, userId, refetch]);

  // Storage first: if that's refused nothing has changed, whereas dropping
  // the metadata row first would leave an unreachable object behind on a
  // half-failure.
  //
  // Both calls need their *results* checked, not just their errors. A
  // storage remove the policy rejects comes back 200 with an empty list, and
  // a PostgREST delete that matches no visible row comes back 200 with no
  // rows — "succeeded at deleting nothing" is exactly what an RLS denial
  // looks like from here, so .select() is what tells the two apart.
  const deleteDocument = useCallback(
    async (document: PatientDocument): Promise<{ error: string | null }> => {
      const denied = 'Only the primary caretaker can delete documents.';

      const { data: removed, error: removeError } = await supabase.storage
        .from(DOCUMENT_BUCKET)
        .remove([document.storagePath]);
      if (removeError) return { error: permissionMessage(removeError.message, denied) };
      if (!removed || removed.length === 0) return { error: denied };

      const { data: deletedRows, error: deleteError } = await supabase
        .from('patient_document')
        .delete()
        .eq('id', document.id)
        .select('id');
      if (deleteError) return { error: permissionMessage(deleteError.message, denied) };
      if (!deletedRows || deletedRows.length === 0) return { error: denied };

      await refetch();
      return { error: null };
    },
    [refetch]
  );

  // A short-lived signed URL for viewing/downloading. The bucket is private,
  // so this is the only way in, and issuing it is itself gated by the
  // storage select policy — a family member gets one, someone off the team
  // doesn't.
  const getDocumentUrl = useCallback(
    async (
      document: PatientDocument,
      // Adds a Content-Disposition: attachment with the original filename.
      // Which one you want is a platform question, not a user one — see
      // lib/open-document.ts.
      options?: { download?: boolean }
    ): Promise<{ url: string | null; error: string | null }> => {
      const { data, error } = await supabase.storage
        .from(DOCUMENT_BUCKET)
        .createSignedUrl(
          document.storagePath,
          SIGNED_URL_TTL_SECONDS,
          options?.download ? { download: document.name } : undefined
        );
      if (error || !data?.signedUrl) {
        return {
          url: null,
          error: permissionMessage(error?.message, 'That document couldn’t be opened.'),
        };
      }
      return { url: data.signedUrl, error: null };
    },
    []
  );

  return { documents, loading, uploading, refetch, uploadDocument, deleteDocument, getDocumentUrl };
}
