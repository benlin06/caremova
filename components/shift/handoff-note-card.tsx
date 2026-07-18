import { StyleSheet, Text, View } from 'react-native';

import { useThemeColor } from '@/hooks/use-theme-color';
import type { HandoffNote } from '@/hooks/use-shift-screen';
import { formatRelativeShort } from '@/lib/format-time';

type HandoffNoteCardProps = {
  note: HandoffNote | null;
  // Live summary of the current shift's logged activity; non-null only
  // while a shift is active. Rendered on top so the card never looks like
  // nothing is being tracked mid-shift.
  shiftSummary: string | null;
};

export function HandoffNoteCard({ note, shiftSummary }: HandoffNoteCardProps) {
  const surface = useThemeColor({}, 'surface');
  const border = useThemeColor({}, 'border');
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');

  return (
    <View style={[styles.card, { backgroundColor: surface, borderColor: border }]}>
      {shiftSummary != null && (
        <View style={styles.block}>
          <Text style={[styles.label, { color: muted }]}>This shift so far</Text>
          <Text style={[styles.summary, { color: text }]}>{shiftSummary}</Text>
        </View>
      )}

      {shiftSummary != null && (
        <View style={[styles.divider, { backgroundColor: border }]} />
      )}

      <View style={styles.block}>
        <Text style={[styles.label, { color: muted }]}>Last handoff</Text>
        {note ? (
          <>
            <Text style={[styles.meta, { color: muted }]}>
              {note.author_name}, {formatRelativeShort(note.created_at)}
            </Text>
            <Text style={[styles.summary, { color: text }]}>{note.summary}</Text>
          </>
        ) : (
          <Text style={[styles.empty, { color: muted }]}>No handoff notes yet.</Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  block: {
    gap: 6,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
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
