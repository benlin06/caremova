import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import { DateTimeField } from '@/components/ui/date-time-field';
import { PillSelect } from '@/components/ui/pill-select';
import { findScheduleConflict, type ActivityLogEntry } from '@/hooks/use-activity-log';
import type { MedicationLogStatus } from '@/hooks/use-medications';
import { useThemeColor } from '@/hooks/use-theme-color';
import { MEDICATION_STATUS_LABEL } from '@/lib/care-report';
import { formatAbsolute, formatClock } from '@/lib/format-time';

const STATUS_OPTIONS: { value: MedicationLogStatus; label: string }[] = [
  { value: 'given', label: 'Given' },
  { value: 'missed', label: 'Missed' },
  { value: 'refused', label: 'Refused' },
];

type EntryChanges = { timestamp?: string; status?: MedicationLogStatus; notes?: string };

type LogEntryDetailSheetProps = {
  visible: boolean;
  entry: ActivityLogEntry | null;
  // The full activity log, used only to check a status edit against sibling
  // entries for the same medication/dose/day — see findScheduleConflict.
  entries: ActivityLogEntry[];
  onClose: () => void;
  onSave: (entry: ActivityLogEntry, changes: EntryChanges) => Promise<{ error: string | null }>;
  onDelete: (entry: ActivityLogEntry) => void;
};

export function LogEntryDetailSheet({
  visible,
  entry,
  entries,
  onClose,
  onSave,
  onDelete,
}: LogEntryDetailSheetProps) {
  // Retains the last non-null entry so content stays rendered while the
  // sheet's close animation plays, instead of the tree vanishing the instant
  // the parent clears its selection.
  const [displayEntry, setDisplayEntry] = useState<ActivityLogEntry | null>(entry);
  const [editedDate, setEditedDate] = useState(() => new Date());
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [editedStatus, setEditedStatus] = useState<MedicationLogStatus | null>(null);
  const [editedNotes, setEditedNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  // Set when a status edit conflicts with another entry for the same
  // medication/dose/day (see findScheduleConflict) — a warning, not a
  // block, so the first Save press shows it and a second one goes through.
  const [scheduleWarning, setScheduleWarning] = useState<string | null>(null);

  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const accent = useThemeColor({}, 'accent');
  const danger = useThemeColor({}, 'danger');
  const warning = useThemeColor({}, 'warning');

  useEffect(() => {
    if (visible && entry) {
      setDisplayEntry(entry);
      setEditedDate(new Date(entry.timestamp));
      setEditedStatus(entry.medicationStatus ?? null);
      setEditedNotes(entry.notes ?? '');
      setSaving(false);
      setErrorMessage(null);
      setScheduleWarning(null);
      setConfirmVisible(false);
      setDeleting(false);
    }
  }, [visible, entry]);

  // A status pick that no longer conflicts (or a fresh one that hasn't been
  // checked yet) shouldn't still show a warning meant for a different pick.
  useEffect(() => {
    setScheduleWarning(null);
  }, [editedStatus]);

  if (!displayEntry) return null;
  const detailEntry = displayEntry;

  const timestampEditable = detailEntry.kind !== 'flag';
  const dirty = editedDate.toISOString() !== new Date(detailEntry.timestamp).toISOString();
  const statusDirty = editedStatus !== null && editedStatus !== detailEntry.medicationStatus;
  const notesDirty = editedNotes.trim() !== (detailEntry.notes ?? '').trim();
  const anyDirty = dirty || statusDirty || notesDirty;

  // Single Save action for the whole sheet — commits whichever of
  // timestamp/status/notes were actually touched, regardless of which
  // section they live in, instead of each section having its own Save. A
  // status edit that conflicts with a sibling entry for the same dose stops
  // here the first time and shows why (scheduleWarning); pressing Save
  // again with the warning already showing goes through regardless.
  const handleSave = async () => {
    if (statusDirty && editedStatus && !scheduleWarning) {
      const conflict = findScheduleConflict(entries, detailEntry, editedStatus);
      if (conflict) {
        const slotLabel = detailEntry.scheduledTime ? ` at ${formatClock(detailEntry.scheduledTime)}` : '';
        setScheduleWarning(
          `Another entry for this dose${slotLabel} is already logged as ${
            MEDICATION_STATUS_LABEL[conflict.medicationStatus!]
          }. Save as ${MEDICATION_STATUS_LABEL[editedStatus]} anyway?`
        );
        return;
      }
    }
    setSaving(true);
    setErrorMessage(null);
    const changes: EntryChanges = {};
    if (dirty) changes.timestamp = editedDate.toISOString();
    if (statusDirty && editedStatus) changes.status = editedStatus;
    if (notesDirty) changes.notes = editedNotes;
    const { error } = await onSave(detailEntry, changes);
    setSaving(false);
    if (error) {
      setErrorMessage(error);
      return;
    }
    onClose();
  };

  // The delete confirmation renders inline within this same BottomSheet
  // rather than as a second stacked <Modal> (as a separate ConfirmDialog
  // would be) — two native Modals opening/closing together is a known
  // source of the touch responder chain getting stuck on-device, so this
  // flow must only ever have one Modal mounted at a time.
  return (
    <BottomSheet visible={visible} onClose={onClose}>
      {confirmVisible ? (
        <View style={styles.content}>
          <Text style={[styles.title, { color: text }]}>Delete this log entry?</Text>
          <Text style={[styles.subtitle, { color: muted }]}>
            You&apos;ll have a few seconds to undo after confirming.
          </Text>
          <View style={[styles.section, { borderTopColor: border }]}>
            <Pressable
              onPress={() => {
                setDeleting(true);
                onClose();
                onDelete(detailEntry);
              }}
              disabled={deleting}
              style={({ pressed }) => [
                styles.deleteButton,
                { backgroundColor: danger, borderColor: danger },
                (pressed || deleting) && styles.dim,
              ]}>
              <Text style={[styles.deleteButtonText, { color: '#fff' }]}>Delete</Text>
            </Pressable>
            <Pressable
              onPress={() => setConfirmVisible(false)}
              disabled={deleting}
              style={({ pressed }) => [styles.cancelButton, (pressed || deleting) && styles.dim]}>
              <Text style={[styles.cancelButtonText, { color: accent }]}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.content}>
          <Text style={[styles.title, { color: text }]}>{detailEntry.title}</Text>
          {detailEntry.subtitle && (
            <Text style={[styles.subtitle, { color: muted }]}>{detailEntry.subtitle}</Text>
          )}
          <Text style={[styles.meta, { color: muted }]}>
            {detailEntry.actorName} · {formatAbsolute(detailEntry.timestamp)}
          </Text>

          <View style={[styles.section, { borderTopColor: border }]}>
            <Text style={[styles.label, { color: muted }]}>Notes</Text>
            <TextInput
              style={[styles.notesInput, { color: text, borderColor: border }]}
              value={editedNotes}
              onChangeText={setEditedNotes}
              placeholder="Add notes"
              placeholderTextColor={muted}
              multiline
              editable={!saving}
            />
          </View>

          {detailEntry.kind === 'medication' && (
            <View style={[styles.section, { borderTopColor: border }]}>
              <Text style={[styles.label, { color: muted }]}>Correct Status</Text>
              <PillSelect options={STATUS_OPTIONS} value={editedStatus} onChange={setEditedStatus} disabled={saving} />
            </View>
          )}

          {timestampEditable && (
            <View style={[styles.section, { borderTopColor: border }]}>
              <Text style={[styles.label, { color: muted }]}>Edit Timestamp</Text>
              <DateTimeField value={editedDate} onChange={setEditedDate} disabled={saving} />
              <Pressable
                onPress={() => setEditedDate(new Date())}
                disabled={saving}
                style={({ pressed }) => [styles.rightNow, pressed && styles.dim]}>
                <Text style={[styles.rightNowText, { color: accent }]}>Right Now</Text>
              </Pressable>
            </View>
          )}

          <View style={[styles.section, { borderTopColor: border }]}>
            {scheduleWarning && (
              <Text style={[styles.scheduleWarning, { color: warning }]}>{scheduleWarning}</Text>
            )}
            {errorMessage && <Text style={[styles.error, { color: danger }]}>{errorMessage}</Text>}
            <Pressable
              onPress={handleSave}
              disabled={saving || !anyDirty}
              style={({ pressed }) => [
                styles.saveButton,
                { backgroundColor: accent },
                (pressed || saving || !anyDirty) && styles.dim,
              ]}>
              {saving ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.saveButtonText}>{scheduleWarning ? 'Save Anyway' : 'Save'}</Text>
              )}
            </Pressable>
            <Pressable
              onPress={() => setConfirmVisible(true)}
              disabled={saving}
              style={({ pressed }) => [styles.deleteButton, { borderColor: danger }, (pressed || saving) && styles.dim]}>
              <Text style={[styles.deleteButtonText, { color: danger }]}>Delete Entry</Text>
            </Pressable>
          </View>
        </View>
      )}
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
    fontSize: 15,
    lineHeight: 20,
  },
  meta: {
    fontSize: 13,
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
  notesInput: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 12,
    fontSize: 15,
    minHeight: 72,
    textAlignVertical: 'top',
  },
  rightNow: {
    alignSelf: 'flex-start',
  },
  rightNowText: {
    fontSize: 14,
    fontWeight: '600',
  },
  error: {
    fontSize: 14,
  },
  scheduleWarning: {
    fontSize: 13,
    lineHeight: 18,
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
  deleteButton: {
    borderWidth: 2,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  deleteButtonText: {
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
