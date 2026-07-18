import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DateTimeField } from '@/components/ui/date-time-field';
import type { ActivityLogEntry } from '@/hooks/use-activity-log';
import { useThemeColor } from '@/hooks/use-theme-color';
import { formatAbsolute } from '@/lib/format-time';

type LogEntryDetailSheetProps = {
  visible: boolean;
  entry: ActivityLogEntry | null;
  onClose: () => void;
  onSaveTimestamp: (entry: ActivityLogEntry, newIso: string) => Promise<{ error: string | null }>;
  onDelete: (entry: ActivityLogEntry) => void;
};

export function LogEntryDetailSheet({
  visible,
  entry,
  onClose,
  onSaveTimestamp,
  onDelete,
}: LogEntryDetailSheetProps) {
  // Retains the last non-null entry so content stays rendered while the
  // sheet's close animation plays, instead of the tree vanishing the instant
  // the parent clears its selection.
  const [displayEntry, setDisplayEntry] = useState<ActivityLogEntry | null>(entry);
  const [editedDate, setEditedDate] = useState(() => new Date());
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmVisible, setConfirmVisible] = useState(false);

  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const accent = useThemeColor({}, 'accent');
  const danger = useThemeColor({}, 'danger');

  useEffect(() => {
    if (visible && entry) {
      setDisplayEntry(entry);
      setEditedDate(new Date(entry.timestamp));
      setErrorMessage(null);
      setSaving(false);
      setConfirmVisible(false);
    }
  }, [visible, entry]);

  if (!displayEntry) return null;
  const detailEntry = displayEntry;

  const timestampEditable = detailEntry.kind !== 'flag';
  const dirty = editedDate.toISOString() !== new Date(detailEntry.timestamp).toISOString();

  const handleSave = async () => {
    setSaving(true);
    setErrorMessage(null);
    const { error } = await onSaveTimestamp(detailEntry, editedDate.toISOString());
    setSaving(false);
    if (error) {
      setErrorMessage(error);
      return;
    }
    onClose();
  };

  return (
    <>
      <BottomSheet visible={visible} onClose={onClose}>
        <View style={styles.content}>
          <Text style={[styles.title, { color: text }]}>{detailEntry.title}</Text>
          {detailEntry.subtitle && (
            <Text style={[styles.subtitle, { color: muted }]}>{detailEntry.subtitle}</Text>
          )}
          <Text style={[styles.meta, { color: muted }]}>
            {detailEntry.actorName} · {formatAbsolute(detailEntry.timestamp)}
          </Text>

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
          )}

          <View style={[styles.section, { borderTopColor: border }]}>
            <Pressable
              onPress={() => setConfirmVisible(true)}
              style={({ pressed }) => [styles.deleteButton, { borderColor: danger }, pressed && styles.dim]}>
              <Text style={[styles.deleteButtonText, { color: danger }]}>Delete Entry</Text>
            </Pressable>
          </View>
        </View>
      </BottomSheet>

      <ConfirmDialog
        visible={confirmVisible}
        title="Delete this log entry?"
        message="This can't be undone."
        confirmLabel="Delete"
        destructive
        onCancel={() => setConfirmVisible(false)}
        onConfirm={() => {
          setConfirmVisible(false);
          onClose();
          onDelete(detailEntry);
        }}
      />
    </>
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
  dim: {
    opacity: 0.6,
  },
});
