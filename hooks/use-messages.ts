import { useCallback, useEffect, useState } from 'react';

import { supabase } from '@/lib/supabase';

export type Message = {
  id: string;
  body: string;
  created_at: string;
  sender_name: string;
  // True when the current user sent this message — the read receipt is only
  // shown on your own outgoing messages.
  isMine: boolean;
  // Number of other team members who have opened the thread since this
  // message was sent (read_by never includes the sender). See
  // 20260724050000_message_read_receipts.sql.
  readByCount: number;
};

type MessageRow = {
  id: string;
  body: string;
  created_at: string;
  sender_id: string;
  read_by: string[] | null;
  sender: { name: string } | { name: string }[] | null;
};

export function useMessages(patientId: string | null, userId: string | null) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);

  const refetch = useCallback(async () => {
    if (!patientId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data } = await supabase
      .from('message')
      .select('id, body, created_at, sender_id, read_by, sender:sender_id(name)')
      .eq('patient_id', patientId)
      .order('created_at', { ascending: true });
    const rows = (data as MessageRow[] | null) ?? [];
    setMessages(
      rows.map((row) => {
        const sender = Array.isArray(row.sender) ? row.sender[0] : row.sender;
        return {
          id: row.id,
          body: row.body,
          created_at: row.created_at,
          sender_name: sender?.name ?? 'Unknown',
          isMine: row.sender_id === userId,
          readByCount: (row.read_by ?? []).length,
        };
      })
    );
    setLoading(false);
  }, [patientId, userId]);

  // Records the current user's read receipt for every message they can see
  // in this thread (append their id to read_by via the RPC — a plain UPDATE
  // is blocked by message_update_primary for non-primary members). Called
  // when the Messages tab gains focus. Refetches afterward so a user's own
  // "Read by N" counts pick up others' receipts too.
  const markRead = useCallback(async () => {
    if (!patientId) return;
    await supabase.rpc('mark_messages_read', { p_patient_id: patientId });
    await refetch();
  }, [patientId, refetch]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const sendMessage = useCallback(
    async (body: string) => {
      if (!patientId || !userId) return { error: 'Not ready yet' };
      const trimmed = body.trim();
      if (!trimmed) return { error: 'Message is empty' };
      const { error } = await supabase
        .from('message')
        .insert({ patient_id: patientId, sender_id: userId, body: trimmed });
      if (error) return { error: error.message };
      await refetch();
      return { error: null };
    },
    [patientId, userId, refetch]
  );

  return { messages, loading, refetch, sendMessage, markRead };
}
