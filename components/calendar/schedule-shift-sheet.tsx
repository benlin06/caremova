import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import { DateTimeField } from '@/components/ui/date-time-field';
import type { NewScheduledShift } from '@/hooks/use-scheduled-shifts';
import { useThemeColor } from '@/hooks/use-theme-color';
import { formatSlotLength } from '@/lib/calendar';

type ScheduleShiftSheetProps = {
  visible: boolean;
  // The day the user tapped "+" on, so the pickers open on the right date
  // instead of always today.
  defaultDay: Date;
  onClose: () => void;
  onSchedule: (shift: NewScheduledShift) => Promise<{ error: string | null }>;
};

// Where a slot lands when nothing is typed: 9am–5pm on the chosen day. A
// default that's a plausible shift beats an 8-tap dance through the pickers
// for the common case.
const DEFAULT_START_HOUR = 9;
const DEFAULT_END_HOUR = 17;

function atHour(day: Date, hour: number): Date {
  const result = new Date(day);
  result.setHours(hour, 0, 0, 0);
  return result;
}

export function ScheduleShiftSheet({
  visible,
  defaultDay,
  onClose,
  onSchedule,
}: ScheduleShiftSheetProps) {
  const [start, setStart] = useState(() => atHour(defaultDay, DEFAULT_START_HOUR));
  const [end, setEnd] = useState(() => atHour(defaultDay, DEFAULT_END_HOUR));
  const [note, setNote] = useState('');
  const [claim, setClaim] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const surface = useThemeColor({}, 'surface');
  const accent = useThemeColor({}, 'accent');
  const danger = useThemeColor({}, 'danger');

  useEffect(() => {
    if (visible) {
      setStart(atHour(defaultDay, DEFAULT_START_HOUR));
      setEnd(atHour(defaultDay, DEFAULT_END_HOUR));
      setNote('');
      setClaim(true);
      setErrorMessage(null);
      setSubmitting(false);
    }
  }, [visible, defaultDay]);

  // Moving the start drags the end with it, preserving the length, so
  // shifting a shift an hour later doesn't silently make it an hour longer.
  const handleStartChange = (next: Date) => {
    const lengthMs = end.getTime() - start.getTime();
    setStart(next);
    if (lengthMs > 0) setEnd(new Date(next.getTime() + lengthMs));
  };

  const valid = end.getTime() > start.getTime();

  const handleSubmit = async () => {
    if (!valid) {
      setErrorMessage('The end time has to be after the start time.');
      return;
    }
    setSubmitting(true);
    setErrorMessage(null);
    const { error } = await onSchedule({
      startsAt: start.toISOString(),
      endsAt: end.toISOString(),
      note: note.trim() || null,
      claim,
    });
    setSubmitting(false);
    if (error) {
      setErrorMessage(error);
      return;
    }
    onClose();
  };

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={styles.content}>
        <Text style={[styles.title, { color: text }]}>Schedule a Shift</Text>
        <Text style={[styles.subtitle, { color: muted }]}>
          Put a window on the calendar. Claim it yourself, or leave it open for someone on the team
          to pick up.
        </Text>

        <View style={styles.section}>
          <Text style={[styles.label, { color: muted }]}>Starts</Text>
          <DateTimeField value={start} onChange={handleStartChange} disabled={submitting} />
        </View>

        <View style={styles.section}>
          <Text style={[styles.label, { color: muted }]}>Ends</Text>
          <DateTimeField value={end} onChange={setEnd} disabled={submitting} />
          {valid && (
            <Text style={[styles.hint, { color: muted }]}>
              {formatSlotLength(start.toISOString(), end.toISOString())} shift
            </Text>
          )}
        </View>

        {/* Two states, not a switch: "who is this for" is the decision, and
            spelling both out avoids the unlabelled-toggle guessing game. */}
        <View style={styles.section}>
          <Text style={[styles.label, { color: muted }]}>Coverage</Text>
          <View style={styles.claimRow}>
            {[
              { value: true, label: "I'll cover it" },
              { value: false, label: 'Leave it open' },
            ].map((option) => {
              const selected = claim === option.value;
              return (
                <Pressable
                  key={option.label}
                  onPress={() => setClaim(option.value)}
                  disabled={submitting}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  style={({ pressed }) => [
                    styles.claimOption,
                    {
                      backgroundColor: selected ? accent : surface,
                      borderColor: selected ? accent : border,
                    },
                    (pressed || submitting) && styles.dim,
                  ]}>
                  <Text style={[styles.claimOptionText, { color: selected ? '#fff' : text }]}>
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <TextInput
          style={[styles.input, { color: text, borderColor: border, backgroundColor: surface }]}
          placeholder="Note (optional — e.g. doctor's appointment at 2)"
          placeholderTextColor={muted}
          value={note}
          onChangeText={setNote}
          editable={!submitting}
          multiline
        />

        {errorMessage && <Text style={[styles.error, { color: danger }]}>{errorMessage}</Text>}

        <Pressable
          onPress={handleSubmit}
          disabled={submitting || !valid}
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: accent },
            (pressed || submitting || !valid) && styles.dim,
          ]}>
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>Add to Calendar</Text>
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
    marginTop: -8,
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
  hint: {
    fontSize: 13,
  },
  claimRow: {
    flexDirection: 'row',
    gap: 8,
  },
  claimOption: {
    flex: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  claimOptionText: {
    fontSize: 14,
    fontWeight: '600',
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 14,
    fontSize: 15,
    minHeight: 56,
  },
  error: {
    fontSize: 14,
  },
  button: {
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
  },
  dim: {
    opacity: 0.6,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
});
