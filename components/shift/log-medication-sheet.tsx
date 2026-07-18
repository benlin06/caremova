import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import { PillSelect } from '@/components/ui/pill-select';
import { useThemeColor } from '@/hooks/use-theme-color';
import type { MedicationLogStatus } from '@/hooks/use-medications';
import type { MedicationToday } from '@/hooks/use-todays-medications';

type LogMedicationSheetProps = {
  visible: boolean;
  userId: string;
  items: MedicationToday[];
  loading: boolean;
  refetch: () => void;
  logMedication: (
    medicationId: string,
    status: MedicationLogStatus,
    administeredBy: string,
    notes?: string
  ) => Promise<{ error: string | null }>;
  onClose: () => void;
  onToast: (message: string) => void;
};

const STATUS_OPTIONS: { value: MedicationLogStatus; label: string }[] = [
  { value: 'given', label: 'Given' },
  { value: 'missed', label: 'Missed' },
  { value: 'refused', label: 'Refused' },
];

function MedicationRow({
  medication,
  submitting,
  notes,
  onNotesChange,
  onSubmit,
}: {
  medication: MedicationToday;
  submitting: boolean;
  notes: string;
  onNotesChange: (text: string) => void;
  onSubmit: (status: MedicationLogStatus) => void;
}) {
  const surface = useThemeColor({}, 'surface');
  const border = useThemeColor({}, 'border');
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const accent = useThemeColor({}, 'accent');
  const warning = useThemeColor({}, 'warning');

  // Selection only decides what a "Log" tap would submit — it never writes
  // by itself, matching the Check In pattern (selectable, deselectable,
  // committed by an explicit action).
  const [selected, setSelected] = useState<MedicationLogStatus | null>(
    medication.status === 'pending' ? null : medication.status
  );

  useEffect(() => {
    setSelected(medication.status === 'pending' ? null : medication.status);
  }, [medication.status]);

  return (
    <View style={[styles.row, { backgroundColor: surface, borderColor: border }]}>
      <View style={styles.rowHeader}>
        <Text style={[styles.medName, { color: text }]}>{medication.name}</Text>
        {medication.dosage && (
          <Text style={[styles.medDosage, { color: muted }]}>{medication.dosage}</Text>
        )}
      </View>
      {!medication.dueToday && (
        <Text style={[styles.offSchedule, { color: warning }]}>
          Not scheduled today{medication.frequencyLabel ? ` (${medication.frequencyLabel})` : ''}
        </Text>
      )}
      <PillSelect
        options={STATUS_OPTIONS}
        value={selected}
        onChange={setSelected}
        disabled={submitting}
        allowDeselect
      />
      <TextInput
        style={[styles.notesInput, { color: text, borderColor: border }]}
        placeholder="Notes (optional)"
        placeholderTextColor={muted}
        value={notes}
        onChangeText={onNotesChange}
        editable={!submitting}
      />
      <Pressable
        onPress={() => selected && onSubmit(selected)}
        disabled={submitting || !selected}
        style={({ pressed }) => [
          styles.logButton,
          { backgroundColor: accent },
          (pressed || submitting || !selected) && styles.dim,
        ]}>
        {submitting ? (
          <ActivityIndicator color="#fff" size="small" />
        ) : (
          <Text style={styles.logButtonText}>Log</Text>
        )}
      </Pressable>
    </View>
  );
}

export function LogMedicationSheet({
  visible,
  userId,
  items,
  loading,
  refetch,
  logMedication,
  onClose,
  onToast,
}: LogMedicationSheetProps) {
  const [notesByMed, setNotesByMed] = useState<Record<string, string>>({});
  const [loggingId, setLoggingId] = useState<string | null>(null);

  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');

  useEffect(() => {
    if (visible) {
      refetch();
      setNotesByMed({});
    }
  }, [visible, refetch]);

  const handleLog = async (medicationId: string, medicationName: string, status: MedicationLogStatus) => {
    setLoggingId(medicationId);
    const { error } = await logMedication(medicationId, status, userId, notesByMed[medicationId]);
    setLoggingId(null);
    if (error) {
      onToast(`Couldn't log: ${error}`);
      return;
    }
    onToast(`${medicationName} logged as ${status}`);
    onClose();
  };

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={styles.content}>
        <Text style={[styles.title, { color: text }]}>Log Medication</Text>
        {loading ? (
          <ActivityIndicator />
        ) : items.length === 0 ? (
          <Text style={[styles.empty, { color: muted }]}>
            No medications yet — add one from the Patient tab.
          </Text>
        ) : (
          <View style={styles.list}>
            {items.map((medication) => (
              <MedicationRow
                key={medication.id}
                medication={medication}
                submitting={loggingId === medication.id}
                notes={notesByMed[medication.id] ?? ''}
                onNotesChange={(value) =>
                  setNotesByMed((prev) => ({ ...prev, [medication.id]: value }))
                }
                onSubmit={(status) => handleLog(medication.id, medication.name, status)}
              />
            ))}
          </View>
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
  empty: {
    fontSize: 15,
    lineHeight: 21,
  },
  list: {
    gap: 10,
  },
  row: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    padding: 14,
    gap: 10,
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  offSchedule: {
    fontSize: 13,
    fontWeight: '600',
    marginTop: -4,
  },
  medName: {
    fontSize: 16,
    fontWeight: '600',
  },
  medDosage: {
    fontSize: 13,
  },
  notesInput: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  logButton: {
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  dim: {
    opacity: 0.6,
  },
  logButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
});
