import { useEffect, useState } from 'react';
import { ActivityIndicator, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import { DateTimeField } from '@/components/ui/date-time-field';
import { PillSelect } from '@/components/ui/pill-select';
import type { ActivitySession } from '@/hooks/use-shift-screen';
import { useThemeColor } from '@/hooks/use-theme-color';
import { formatAbsolute } from '@/lib/format-time';

type LogMode = 'inProgress' | 'completed';

type LogActivitySheetProps = {
  visible: boolean;
  // When set, the sheet is closing out that specific in-progress activity
  // instead of logging a new one. Sleep gets away with deriving this from a
  // single activeSleep prop; activities can overlap, so the caller says
  // which one.
  endingActivity: ActivitySession | null;
  // Previously used activity names for this patient, newest first.
  suggestions: string[];
  onClose: () => void;
  onStart: (name: string, startIso: string, notes?: string) => Promise<{ error: string | null }>;
  onEnd: (
    activity: ActivitySession,
    endIso: string,
    notes?: string
  ) => Promise<{ error: string | null }>;
  onLogCompleted: (
    name: string,
    startIso: string,
    endIso: string,
    notes?: string
  ) => Promise<{ error: string | null }>;
};

const MODE_OPTIONS: { value: LogMode; label: string }[] = [
  { value: 'inProgress', label: 'Happening now' },
  { value: 'completed', label: 'Already ended' },
];

// Same two-shapes-in-one-sheet structure as LogSleepSheet: either an
// activity is starting now (end time filled in later, from the ongoing card
// on the Shift screen) or it's already over and both times are known. The
// one thing sleep doesn't need is a name, which is what the field and
// quick-select chips at the top are for.
export function LogActivitySheet({
  visible,
  endingActivity,
  suggestions,
  onClose,
  onStart,
  onEnd,
  onLogCompleted,
}: LogActivitySheetProps) {
  const [mode, setMode] = useState<LogMode>('inProgress');
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState(() => new Date());
  const [endDate, setEndDate] = useState(() => new Date());
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const surface = useThemeColor({}, 'surface');
  const accent = useThemeColor({}, 'accent');
  const danger = useThemeColor({}, 'danger');

  const ending = !!endingActivity;

  useEffect(() => {
    if (visible) {
      const now = new Date();
      setMode('inProgress');
      setName(endingActivity?.name ?? '');
      setStartDate(now);
      setEndDate(now);
      setNotes(endingActivity?.notes ?? '');
      setErrorMessage(null);
    }
  }, [visible, endingActivity]);

  const trimmedName = name.trim();
  const canSubmit = ending || trimmedName.length > 0;

  const handleConfirm = async () => {
    if (!canSubmit) return;
    // The sheet is about to be replaced by a toast; leaving the keyboard up
    // over it is the state this was reported in. Safe to do before reading
    // the times because DateTimeField applies them as they're typed rather
    // than on blur.
    Keyboard.dismiss();
    setSubmitting(true);
    setErrorMessage(null);

    let result: { error: string | null };
    if (endingActivity) {
      if (endDate.getTime() <= new Date(endingActivity.startedAt).getTime()) {
        setSubmitting(false);
        setErrorMessage('End time must be after the start time.');
        return;
      }
      result = await onEnd(endingActivity, endDate.toISOString(), notes.trim() || undefined);
    } else if (mode === 'inProgress') {
      result = await onStart(trimmedName, startDate.toISOString(), notes.trim() || undefined);
    } else if (endDate.getTime() <= startDate.getTime()) {
      setSubmitting(false);
      setErrorMessage('End time must be after start time.');
      return;
    } else {
      result = await onLogCompleted(
        trimmedName,
        startDate.toISOString(),
        endDate.toISOString(),
        notes.trim() || undefined
      );
    }

    setSubmitting(false);
    if (result.error) {
      setErrorMessage(result.error);
      return;
    }
    onClose();
  };

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={styles.content}>
        <Text style={[styles.title, { color: text }]}>
          {ending ? `End ${endingActivity.name}` : 'Log Activity'}
        </Text>

        {ending ? (
          <Text style={[styles.subtitle, { color: muted }]}>
            Started {formatAbsolute(endingActivity.startedAt)}.
          </Text>
        ) : (
          <>
            <View style={styles.section}>
              <Text style={[styles.label, { color: muted }]}>Activity</Text>
              {/* Suggestions come from this patient's own logging history
                  (see use-activity-names.ts) and only ever pre-fill the
                  field below — anything new can still be typed straight in,
                  and becomes a suggestion itself next time. */}
              {suggestions.length > 0 && (
                <View style={styles.chipRow}>
                  {suggestions.map((suggestion) => {
                    const active = trimmedName.toLowerCase() === suggestion.toLowerCase();
                    return (
                      <Pressable
                        key={suggestion}
                        onPress={() => {
                          // Same reason as PillSelect: a tap this Pressable
                          // handles never reaches the sheet's
                          // dismiss-on-tap wrapper.
                          Keyboard.dismiss();
                          setName(active ? '' : suggestion);
                        }}
                        disabled={submitting}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        style={({ pressed }) => [
                          styles.chip,
                          {
                            backgroundColor: active ? accent : surface,
                            borderColor: active ? accent : border,
                          },
                          (pressed || submitting) && styles.dim,
                        ]}>
                        <Text style={[styles.chipText, { color: active ? '#fff' : text }]}>
                          {suggestion}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}
              <TextInput
                style={[styles.input, { color: text, borderColor: border, backgroundColor: surface }]}
                placeholder="e.g. Walk, Physical therapy, Doctor visit"
                placeholderTextColor={muted}
                value={name}
                onChangeText={setName}
                editable={!submitting}
              />
            </View>

            <View style={styles.section}>
              <Text style={[styles.label, { color: muted }]}>Status</Text>
              <PillSelect
                options={MODE_OPTIONS}
                value={mode}
                onChange={(value) => value && setMode(value)}
                disabled={submitting}
              />
            </View>

            <View style={styles.section}>
              <Text style={[styles.label, { color: muted }]}>Start</Text>
              <DateTimeField value={startDate} onChange={setStartDate} disabled={submitting} />
            </View>
          </>
        )}

        {(ending || mode === 'completed') && (
          <View style={styles.section}>
            <Text style={[styles.label, { color: muted }]}>End</Text>
            <DateTimeField value={endDate} onChange={setEndDate} disabled={submitting} />
          </View>
        )}

        <TextInput
          style={[styles.input, { color: text, borderColor: border, backgroundColor: surface }]}
          placeholder="Notes (optional, e.g. tired afterwards, used walker)"
          placeholderTextColor={muted}
          value={notes}
          onChangeText={setNotes}
          editable={!submitting}
        />

        {errorMessage && <Text style={[styles.error, { color: danger }]}>{errorMessage}</Text>}

        <Pressable
          onPress={handleConfirm}
          disabled={submitting || !canSubmit}
          style={({ pressed }) => [
            styles.confirmButton,
            { backgroundColor: accent },
            (pressed || submitting || !canSubmit) && styles.dim,
          ]}>
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.confirmText}>
              {ending ? 'End Activity' : mode === 'inProgress' ? 'Start Activity' : 'Log Activity'}
            </Text>
          )}
        </Pressable>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: 8,
    gap: 16,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 19,
  },
  section: {
    gap: 8,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 18,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  chipText: {
    fontSize: 14,
    fontWeight: '600',
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 14,
    fontSize: 15,
  },
  error: {
    fontSize: 14,
  },
  confirmButton: {
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
  },
  dim: {
    opacity: 0.6,
  },
  confirmText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
});
