import { useCallback, useEffect, useState } from 'react';

import { supabase } from '@/lib/supabase';

export type Message = {
  id: string;
  body: string;
  created_at: string;
  sender_name: string;
};

type MessageRow = {
  id: string;
  body: string;
  created_at: string;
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
      .select('id, body, created_at, sender:sender_id(name)')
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
        };
      })
    );
    setLoading(false);
  }, [patientId]);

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

  return { messages, loading, refetch, sendMessage };
}
