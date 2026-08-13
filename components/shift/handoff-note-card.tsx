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

const CATEGORY_LABEL: Record<ShiftEntry['kind'], string> = {
  medication: 'Medications',
  intake: 'Food & fluid',
  checkIn: 'Check-ins',
  sleep: 'Sleep',
  activity: 'Activities',
  flag: 'Flags',
};

// A fixed order (rather than "most recent category first") so the collapsed
// card doesn't reshuffle every time something new is logged — the same
// reason the category set itself is fixed rather than derived.
const CATEGORY_ORDER: ShiftEntry['kind'][] = [
  'medication',
  'intake',
  'checkIn',
  'sleep',
  'activity',
  'flag',
];

type CategorySummary = { kind: ShiftEntry['kind']; count: number; latestAt: string };

// One line per category with at least one entry this shift — "Medications ·
// 3 · 12m ago" — rather than the itemised paragraph buildShiftSummary
// produces (that text is still what the actual handoff note gets, via
// draftHandoffSummary in use-shift-screen.ts; this is only what the card
// shows before anyone taps to expand it).
function summarizeByCategory(entries: ShiftEntry[]): CategorySummary[] {
  return CATEGORY_ORDER.flatMap((kind) => {
    const matching = entries.filter((entry) => entry.kind === kind);
    if (matching.length === 0) return [];
    const latestAt = matching.reduce((latest, entry) => (entry.at > latest ? entry.at : latest), matching[0].at);
    return [{ kind, count: matching.length, latestAt }];
  });
}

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
  const categories = summarizeByCategory(shiftEntries);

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
          ) : categories.length > 0 ? (
            <View style={styles.categoryLines}>
              {categories.map((category) => (
                <View key={category.kind} style={styles.categoryRow}>
                  <IconSymbol
                    name={ENTRY_ICON[category.kind]}
                    size={13}
                    color={category.kind === 'flag' ? danger : muted}
                  />
                  <Text style={[styles.categoryText, { color: text }]}>
                    {CATEGORY_LABEL[category.kind]} · {category.count}
                  </Text>
                  <Text style={[styles.categoryTime, { color: muted }]}>
                    {formatRelativeShort(category.latestAt)}
                  </Text>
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
  categoryLines: {
    gap: 4,
    marginTop: 2,
  },
  categoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  categoryText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
  },
  categoryTime: {
    fontSize: 12,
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
