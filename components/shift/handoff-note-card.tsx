import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { IconSymbol, type IconSymbolName } from '@/components/ui/icon-symbol';
import { useThemeColor } from '@/hooks/use-theme-color';
import type { HandoffNote, ShiftEntry } from '@/hooks/use-shift-screen';
import { formatClock, formatRelativeShort } from '@/lib/format-time';

type HandoffNoteCardProps = {
  note: HandoffNote | null;
  // Live summary of the current shift's logged activity; non-null only
  // while a shift is active. Rendered on top so the card never looks like
  // nothing is being tracked mid-shift. Capped for the at-a-glance view —
  // see SHIFT_SUMMARY_DISPLAY_CAP in use-shift-screen.ts.
  shiftSummary: string | null;
  // The same shift, uncapped and itemised: every logged event, oldest
  // first. Shown when the card is expanded, so the compact summary can go
  // on being compact without that being the only view of the shift anyone
  // has. (The exported report never reads either of these — it queries the
  // logs directly; see lib/care-report.ts.)
  shiftEntries: ShiftEntry[];
};

const ENTRY_ICON: Record<ShiftEntry['kind'], IconSymbolName> = {
  medication: 'pills.fill',
  intake: 'drop.fill',
  checkIn: 'checkmark.circle.fill',
  sleep: 'moon.fill',
  activity: 'figure.walk',
  flag: 'flag.fill',
};

export function HandoffNoteCard({ note, shiftSummary, shiftEntries }: HandoffNoteCardProps) {
  const [expanded, setExpanded] = useState(false);
  const surface = useThemeColor({}, 'surface');
  const border = useThemeColor({}, 'border');
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const accent = useThemeColor({}, 'accent');
  const danger = useThemeColor({}, 'danger');

  // Nothing logged yet means there is nothing to expand into — the card
  // still says so, it just isn't pretending to be a button.
  const canExpand = shiftSummary != null && shiftEntries.length > 0;

  return (
    <View style={[styles.card, { backgroundColor: surface, borderColor: border }]}>
      {shiftSummary != null && (
        <Pressable
          onPress={canExpand ? () => setExpanded((prev) => !prev) : undefined}
          disabled={!canExpand}
          accessibilityRole={canExpand ? 'button' : undefined}
          accessibilityState={canExpand ? { expanded } : undefined}
          accessibilityLabel={
            canExpand
              ? expanded
                ? 'Collapse this shift so far'
                : `Show everything logged this shift — ${shiftEntries.length} entries`
              : undefined
          }
          style={({ pressed }) => [styles.block, pressed && canExpand && styles.dim]}>
          <View style={styles.blockHeader}>
            <Text style={[styles.label, { color: muted }]}>This shift so far</Text>
            {canExpand && (
              <View style={styles.expandHint}>
                <Text style={[styles.expandHintText, { color: accent }]}>
                  {expanded ? 'Less' : `All ${shiftEntries.length}`}
                </Text>
                <IconSymbol
                  name={expanded ? 'chevron.up' : 'chevron.down'}
                  size={13}
                  color={accent}
                />
              </View>
            )}
          </View>

          {expanded ? (
            <View style={styles.entries}>
              {shiftEntries.map((entry) => (
                <View key={entry.id} style={styles.entryRow}>
                  <Text style={[styles.entryTime, { color: muted }]}>{formatClock(entry.at)}</Text>
                  <IconSymbol
                    name={ENTRY_ICON[entry.kind]}
                    size={14}
                    color={entry.kind === 'flag' ? danger : muted}
                  />
                  <View style={styles.entryBody}>
                    <Text style={[styles.entryTitle, { color: text }]}>{entry.title}</Text>
                    {entry.detail && (
                      <Text style={[styles.entryDetail, { color: muted }]}>{entry.detail}</Text>
                    )}
                  </View>
                </View>
              ))}
            </View>
          ) : (
            <Text style={[styles.summary, { color: text }]}>{shiftSummary}</Text>
          )}
        </Pressable>
      )}

      {shiftSummary != null && <View style={[styles.divider, { backgroundColor: border }]} />}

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
  blockHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  expandHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  expandHintText: {
    fontSize: 12,
    fontWeight: '700',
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
  entries: {
    gap: 10,
    marginTop: 2,
  },
  entryRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  // Fixed width so the times form a column and the eye can run down it.
  entryTime: {
    width: 62,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  entryBody: {
    flex: 1,
    gap: 1,
  },
  entryTitle: {
    fontSize: 15,
    lineHeight: 20,
  },
  entryDetail: {
    fontSize: 13,
  },
  empty: {
    fontSize: 15,
  },
  dim: {
    opacity: 0.6,
  },
});
