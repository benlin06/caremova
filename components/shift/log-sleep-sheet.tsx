import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import { DateTimeField } from '@/components/ui/date-time-field';
import { PillSelect } from '@/components/ui/pill-select';
import type { SleepSession } from '@/hooks/use-shift-screen';
import { useThemeColor } from '@/hooks/use-theme-color';
import { formatAbsolute } from '@/lib/format-time';

type LogMode = 'inProgress' | 'completed';

type LogSleepSheetProps = {
  visible: boolean;
  activeSleep: SleepSession | null;
  onClose: () => void;
  onStart: (startIso: string, notes?: string) => Promise<{ error: string | null }>;
  onEnd: (endIso: string, notes?: string) => Promise<{ error: string | null }>;
  onLogCompleted: (startIso: string, endIso: string, notes?: string) => Promise<{ error: string | null }>;
};

const MODE_OPTIONS: { value: LogMode; label: string }[] = [
  { value: 'inProgress', label: 'Still sleeping' },
  { value: 'completed', label: 'Already ended' },
];

// Two shapes in one sheet, mirroring how shift start/end works but simpler
// (no ownership, just one row): if a sleep session is already in progress
// (activeSleep set), the sheet only offers "End Sleep". Otherwise it lets
// the caretaker either start one now, or log one that's already over with
// both times known up front.
export function LogSleepSheet({ visible, activeSleep, onClose, onStart, onEnd, onLogCompleted }: LogSleepSheetProps) {
  const [mode, setMode] = useState<LogMode>('inProgress');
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

  const ending = !!activeSleep;

  useEffect(() => {
    if (visible) {
      const now = new Date();
      setMode('inProgress');
      setStartDate(now);
      setEndDate(now);
      setNotes(activeSleep?.notes ?? '');
      setErrorMessage(null);
    }
  }, [visible, activeSleep]);

  const handleConfirm = async () => {
    setSubmitting(true);
    setErrorMessage(null);

    let result: { error: string | null };
    if (ending) {
      result = await onEnd(new Date().toISOString(), notes.trim() || undefined);
    } else if (mode === 'inProgress') {
      result = await onStart(startDate.toISOString(), notes.trim() || undefined);
    } else if (endDate.getTime() <= startDate.getTime()) {
      setSubmitting(false);
      setErrorMessage('End time must be after start time.');
      return;
    } else {
      result = await onLogCompleted(startDate.toISOString(), endDate.toISOString(), notes.trim() || undefined);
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
        <Text style={[styles.title, { color: text }]}>{ending ? 'End Sleep' : 'Log Sleep'}</Text>

        {ending ? (
          <Text style={[styles.subtitle, { color: muted }]}>
            Sleeping since {formatAbsolute(activeSleep.startedAt)}.
          </Text>
        ) : (
          <>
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

            {mode === 'completed' && (
              <View style={styles.section}>
                <Text style={[styles.label, { color: muted }]}>End</Text>
                <DateTimeField value={endDate} onChange={setEndDate} disabled={submitting} />
              </View>
            )}
          </>
        )}

        <TextInput
          style={[styles.input, { color: text, borderColor: border, backgroundColor: surface }]}
          placeholder="Notes (optional, e.g. restless, woke up twice)"
          placeholderTextColor={muted}
          value={notes}
          onChangeText={setNotes}
          editable={!submitting}
        />

        {errorMessage && <Text style={[styles.error, { color: danger }]}>{errorMessage}</Text>}

        <Pressable
          onPress={handleConfirm}
          disabled={submitting}
          style={({ pressed }) => [
            styles.confirmButton,
            { backgroundColor: accent },
            (pressed || submitting) && styles.dim,
          ]}>
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.confirmText}>
              {ending ? 'End Sleep' : mode === 'inProgress' ? 'Start Sleep' : 'Log Sleep'}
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
