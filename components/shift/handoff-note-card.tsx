import { StyleSheet, Text, View } from 'react-native';

import { useThemeColor } from '@/hooks/use-theme-color';
import type { HandoffNote } from '@/hooks/use-shift-screen';
import { formatRelativeShort } from '@/lib/format-time';

type HandoffNoteCardProps = {
  note: HandoffNote | null;
};

export function HandoffNoteCard({ note }: HandoffNoteCardProps) {
  const surface = useThemeColor({}, 'surface');
  const border = useThemeColor({}, 'border');
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');

  if (!note) {
    return (
      <View style={[styles.card, { backgroundColor: surface, borderColor: border }]}>
        <Text style={[styles.empty, { color: muted }]}>No handoff notes yet.</Text>
      </View>
    );
  }

  return (
    <View style={[styles.card, { backgroundColor: surface, borderColor: border }]}>
      <Text style={[styles.meta, { color: muted }]}>
        {note.author_name}, {formatRelativeShort(note.created_at)}
      </Text>
      <Text style={[styles.summary, { color: text }]}>{note.summary}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
    padding: 16,
    gap: 6,
  },
  meta: {
    fontSize: 13,
    fontWeight: '600',
  },
  summary: {
    fontSize: 16,
    lineHeight: 22,
  },
  empty: {
    fontSize: 15,
  },
});
