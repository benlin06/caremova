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
  canReopen: boolean;
  onClose: () => void;
  onCorrectEndTime: (newEndIso: string) => Promise<{ error: string | null }>;
  onReopen: () => Promise<{ error: string | null }>;
};

// Corrections for the last ended shift (Part A #7): fixing a wrong end time,
// or reopening it entirely if it was ended by mistake. The reopen
// confirmation renders inline within this same BottomSheet (toggled by
// confirmingReopen) rather than as a second stacked <Modal> — see
// log-entry-detail-sheet.tsx's identical pattern and the reason documented
// there.
export function ShiftCorrectionSheet({
  visible,
  shift,
  canReopen,
  onClose,
  onCorrectEndTime,
  onReopen,
}: ShiftCorrectionSheetProps) {
  const [editedEnd, setEditedEnd] = useState(() => new Date());
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmingReopen, setConfirmingReopen] = useState(false);
  const [reopening, setReopening] = useState(false);
  const [reopenError, setReopenError] = useState<string | null>(null);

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
      setConfirmingReopen(false);
      setReopening(false);
      setReopenError(null);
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

  const handleReopen = async () => {
    setReopening(true);
    setReopenError(null);
    const { error } = await onReopen();
    setReopening(false);
    if (error) {
      setReopenError(error);
      return;
    }
    onClose();
  };

  if (confirmingReopen) {
    return (
      <BottomSheet visible={visible} onClose={onClose}>
        <View style={styles.content}>
          <Text style={[styles.title, { color: text }]}>Reopen this shift?</Text>
          <Text style={[styles.subtitle, { color: muted }]}>
            {shift.caretaker_name}&apos;s shift will become active again and this will show as an
            ongoing shift to the whole care team. Its handoff note stays as a historical record —
            it won&apos;t be removed.
          </Text>
          {reopenError && <Text style={[styles.error, { color: danger }]}>{reopenError}</Text>}
          <View style={[styles.section, { borderTopColor: border }]}>
            <Pressable
              onPress={handleReopen}
              disabled={reopening}
              style={({ pressed }) => [
                styles.reopenConfirmButton,
                { backgroundColor: danger, borderColor: danger },
                (pressed || reopening) && styles.dim,
              ]}>
              {reopening ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={[styles.reopenConfirmButtonText, { color: '#fff' }]}>Reopen Shift</Text>
              )}
            </Pressable>
            <Pressable
              onPress={() => setConfirmingReopen(false)}
              disabled={reopening}
              style={({ pressed }) => [styles.cancelButton, (pressed || reopening) && styles.dim]}>
              <Text style={[styles.cancelButtonText, { color: accent }]}>Back</Text>
            </Pressable>
          </View>
        </View>
      </BottomSheet>
    );
  }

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

        {canReopen && (
          <View style={[styles.section, { borderTopColor: border }]}>
            <Pressable
              onPress={() => setConfirmingReopen(true)}
              style={({ pressed }) => [styles.reopenButton, { borderColor: danger }, pressed && styles.dim]}>
              <Text style={[styles.reopenButtonText, { color: danger }]}>Reopen Shift</Text>
            </Pressable>
          </View>
        )}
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
  reopenButton: {
    borderWidth: 2,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  reopenButtonText: {
    fontSize: 15,
    fontWeight: '700',
  },
  reopenConfirmButton: {
    borderWidth: 2,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  reopenConfirmButtonText: {
    fontSize: 15,
    fontWeight: '700',
  },
  cancelButton: {
    alignItems: 'center',
    paddingVertical: 14,
  },
  cancelButtonText: {
    fontSize: 15,
    fontWeight: '600',
  },
  dim: {
    opacity: 0.6,
  },
});
