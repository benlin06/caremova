import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import { DateTimeField } from '@/components/ui/date-time-field';
import type { EndedShift } from '@/hooks/use-shift-screen';
import { useThemeColor } from '@/hooks/use-theme-color';
import { formatAbsolute, formatDuration } from '@/lib/format-time';

type ShiftCorrectionSheetProps = {
  visible: boolean;
  shift: EndedShift | null;
  onClose: () => void;
  onCorrectEndTime: (newEndIso: string) => Promise<{ error: string | null }>;
};

// Correction for the last ended shift (Part A #7): fixing a wrong end time.
// Reopening an ended shift entirely was removed as a half-built, confusing
// option — correcting the end time covers the "ended by mistake at the
// wrong time" case without resurrecting an already-closed shift.
export function ShiftCorrectionSheet({
  visible,
  shift,
  onClose,
  onCorrectEndTime,
}: ShiftCorrectionSheetProps) {
  const [editedEnd, setEditedEnd] = useState(() => new Date());
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const accent = useThemeColor({}, 'accent');
  const danger = useThemeColor({}, 'danger');

  useEffect(() => {
    if (visible && shift) {
      setEditedEnd(new Date(shift.ended_at));
      setSaving(false);
      setErrorMessage(null);
    }
  }, [visible, shift]);

  if (!shift) return null;

  const dirty = editedEnd.toISOString() !== new Date(shift.ended_at).toISOString();

  const handleSave = async () => {
    setSaving(true);
    setErrorMessage(null);
    const { error } = await onCorrectEndTime(editedEnd.toISOString());
    setSaving(false);
    if (error) {
      setErrorMessage(error);
      return;
    }
    onClose();
  };

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={styles.content}>
        <Text style={[styles.title, { color: text }]}>Last Shift</Text>
        <Text style={[styles.subtitle, { color: muted }]}>
          {shift.caretaker_name} · {formatAbsolute(shift.started_at)} – {formatAbsolute(shift.ended_at)} (
          {formatDuration(shift.started_at, new Date(shift.ended_at))})
        </Text>

        <View style={[styles.section, { borderTopColor: border }]}>
          <Text style={[styles.label, { color: muted }]}>Correct End Time</Text>
          <DateTimeField value={editedEnd} onChange={setEditedEnd} disabled={saving} />
          {errorMessage && <Text style={[styles.error, { color: danger }]}>{errorMessage}</Text>}
          <Pressable
            onPress={handleSave}
            disabled={saving || !dirty}
            style={({ pressed }) => [
              styles.saveButton,
              { backgroundColor: accent },
              (pressed || saving || !dirty) && styles.dim,
            ]}>
            {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveButtonText}>Save</Text>}
          </Pressable>
        </View>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: 8,
    gap: 4,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 19,
    marginTop: 2,
  },
  section: {
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: 16,
    paddingTop: 16,
    gap: 10,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  error: {
    fontSize: 14,
  },
  saveButton: {
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  saveButtonText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
  },
  dim: {
    opacity: 0.6,
  },
});
