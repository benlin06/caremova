import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { MedicationScheduleFields } from '@/components/shift/medication-schedule-fields';
import { ReminderTimesField } from '@/components/shift/reminder-times-field';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import type { Medication, MedicationFields } from '@/hooks/use-medications';
import { useThemeColor } from '@/hooks/use-theme-color';
import type { MedicationFrequency } from '@/lib/medication-schedule';

type EditMedicationSheetProps = {
  visible: boolean;
  medication: Medication | null;
  canDelete: boolean;
  onClose: () => void;
  onSave: (id: string, fields: MedicationFields) => Promise<{ error: string | null }>;
  onDelete: (id: string) => Promise<{ error: string | null }>;
};

export function EditMedicationSheet({
  visible,
  medication,
  canDelete,
  onClose,
  onSave,
  onDelete,
}: EditMedicationSheetProps) {
  const [name, setName] = useState('');
  const [dosage, setDosage] = useState('');
  const [frequency, setFrequency] = useState<MedicationFrequency>('daily');
  const [days, setDays] = useState<number[]>([]);
  const [times, setTimes] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  // The delete confirmation renders inline within this same BottomSheet
  // (toggled by confirmingDelete) rather than as a second stacked <Modal> —
  // see log-entry-detail-sheet.tsx's identical pattern and the reason
  // documented there: two native Modals opening/closing together is a known
  // source of the touch responder chain getting stuck on-device.
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const surface = useThemeColor({}, 'surface');
  const accent = useThemeColor({}, 'accent');
  const danger = useThemeColor({}, 'danger');
  const warning = useThemeColor({}, 'warning');

  useEffect(() => {
    if (visible && medication) {
      setName(medication.name);
      setDosage(medication.dosage ?? '');
      setFrequency(medication.frequency);
      setDays(medication.days);
      setTimes(medication.times);
      setErrorMessage(null);
      setConfirmingDelete(false);
      setDeleting(false);
    }
  }, [visible, medication]);

  if (!medication) return null;

  const handleDelete = async () => {
    setDeleting(true);
    setErrorMessage(null);
    const { error } = await onDelete(medication.id);
    setDeleting(false);
    if (error) {
      setErrorMessage(error);
      return;
    }
    onClose();
  };

  if (confirmingDelete) {
    return (
      <BottomSheet visible={visible} onClose={onClose}>
        <View style={styles.content}>
          <Text style={[styles.title, { color: text }]}>Delete {medication.name}?</Text>
          <Text style={[styles.deleteWarning, { color: muted }]}>
            This removes it from the medication list and today&apos;s logging, but its past log
            entries stay in the Activity Log.
          </Text>
          {errorMessage && <Text style={[styles.error, { color: danger }]}>{errorMessage}</Text>}
          <Pressable
            onPress={handleDelete}
            disabled={deleting}
            style={({ pressed }) => [
              styles.deleteConfirmButton,
              { backgroundColor: danger },
              (pressed || deleting) && styles.dim,
            ]}>
            {deleting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.deleteConfirmButtonText}>Delete Medication</Text>
            )}
          </Pressable>
          <Pressable
            onPress={() => setConfirmingDelete(false)}
            disabled={deleting}
            style={({ pressed }) => [styles.cancelButton, (pressed || deleting) && styles.dim]}>
            <Text style={[styles.cancelButtonText, { color: accent }]}>Cancel</Text>
          </Pressable>
        </View>
      </BottomSheet>
    );
  }

  const handleSave = async () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setErrorMessage('Medication name is required.');
      return;
    }
    if (frequency === 'weekly' && days.length === 0) {
      setErrorMessage('Pick at least one day for this medication.');
      return;
    }
    setSubmitting(true);
    setErrorMessage(null);
    const { error } = await onSave(medication.id, {
      name: trimmedName,
      dosage: dosage.trim() || null,
      frequency,
      days,
      times,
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
        <Text style={[styles.title, { color: text }]}>Edit Medication</Text>

        <TextInput
          style={[styles.input, { color: text, borderColor: border, backgroundColor: surface }]}
          placeholder="Medication name"
          placeholderTextColor={muted}
          value={name}
          onChangeText={setName}
          editable={!submitting}
        />
        <TextInput
          style={[styles.input, { color: text, borderColor: border, backgroundColor: surface }]}
          placeholder="Dosage (e.g. 10mg)"
          placeholderTextColor={muted}
          value={dosage}
          onChangeText={setDosage}
          editable={!submitting}
        />
        <MedicationScheduleFields
          frequency={frequency}
          onFrequencyChange={setFrequency}
          days={days}
          onDaysChange={setDays}
          disabled={submitting}
        />
        {medication.needsTimeReview && (
          <Text style={[styles.reviewHint, { color: warning }]}>
            {medication.legacyScheduleNote
              ? `Carried over from “${medication.legacyScheduleNote}” — set the actual dose times below.`
              : 'This medication has no specific dose times yet — set them below.'}
          </Text>
        )}
        <ReminderTimesField times={times} onChange={setTimes} disabled={submitting} />

        {errorMessage && <Text style={[styles.error, { color: danger }]}>{errorMessage}</Text>}

        <Pressable
          onPress={handleSave}
          disabled={submitting}
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: accent },
            (pressed || submitting) && styles.dim,
          ]}>
          {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Save Changes</Text>}
        </Pressable>

        {canDelete && (
          <Pressable
            onPress={() => setConfirmingDelete(true)}
            disabled={submitting}
            style={({ pressed }) => [styles.deleteLink, pressed && styles.dim]}>
            <Text style={[styles.deleteLinkText, { color: danger }]}>Delete Medication</Text>
          </Pressable>
        )}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: 8,
    gap: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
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
  reviewHint: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: -4,
  },
  button: {
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 4,
  },
  dim: {
    opacity: 0.6,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  deleteLink: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  deleteLinkText: {
    fontSize: 14,
    fontWeight: '600',
  },
  deleteWarning: {
    fontSize: 14,
    lineHeight: 19,
  },
  deleteConfirmButton: {
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 8,
  },
  deleteConfirmButtonText: {
    color: '#fff',
    fontSize: 16,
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
});
