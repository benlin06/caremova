import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import { PillSelect } from '@/components/ui/pill-select';
import { useThemeColor } from '@/hooks/use-theme-color';
import type { MedicationLogStatus } from '@/hooks/use-medications';
import type { MedicationToday } from '@/hooks/use-todays-medications';
import { MEDICATION_STATUS_LABEL } from '@/lib/care-report';
import { formatClock } from '@/lib/format-time';

type LogMedicationSheetProps = {
  visible: boolean;
  userId: string;
  items: MedicationToday[];
  loading: boolean;
  // Set when the sheet was opened from a specific row in Today's
  // Medications rather than from the Log Medication tile: that medication
  // is the only one shown, so the tap lands straight in its flow instead of
  // in a list the caretaker has to find it in again. The rest stay one tap
  // away — see "Show all medications" below.
  focusMedicationId: string | null;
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
      {/* The sheet stays open after a log, so the row itself has to carry
          the confirmation — otherwise a second dose logged in the same
          sitting is indistinguishable from a tap that didn't take. */}
      {medication.status !== 'pending' && medication.loggedAt && (
        <Text style={[styles.loggedNote, { color: accent }]}>
          {MEDICATION_STATUS_LABEL[medication.status]} at {formatClock(medication.loggedAt)}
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
  focusMedicationId,
  refetch,
  logMedication,
  onClose,
  onToast,
}: LogMedicationSheetProps) {
  const [notesByMed, setNotesByMed] = useState<Record<string, string>>({});
  const [loggingId, setLoggingId] = useState<string | null>(null);
  // Only meaningful while focusMedicationId is set — the escape hatch from
  // the single-medication view back to the whole list.
  const [showAll, setShowAll] = useState(false);

  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const accent = useThemeColor({}, 'accent');

  useEffect(() => {
    if (visible) {
      refetch();
      setNotesByMed({});
      setShowAll(false);
    }
  }, [visible, refetch]);

  // Deliberately does NOT close the sheet. Medications come in rounds — the
  // morning three, the evening two — and closing after each one made logging
  // a round mean reopening and re-finding the list every time. The row the
  // caretaker just logged re-renders with its new status (items is the same
  // useTodaysMedications state the Shift screen renders), so the sheet
  // doubles as the confirmation, and the button below is how it's left.
  const handleLog = async (medicationId: string, medicationName: string, status: MedicationLogStatus) => {
    setLoggingId(medicationId);
    const { error } = await logMedication(medicationId, status, userId, notesByMed[medicationId]);
    setLoggingId(null);
    if (error) {
      onToast(`Couldn't log: ${error}`);
      return;
    }
    // The note belonged to that one dose, not to the next one logged in the
    // same sitting.
    setNotesByMed((prev) => ({ ...prev, [medicationId]: '' }));
    onToast(`${medicationName} logged as ${status}`);
  };

  const focused = focusMedicationId
    ? items.find((medication) => medication.id === focusMedicationId) ?? null
    : null;
  // A focused medication that's since been deleted falls back to the full
  // list rather than to an empty sheet.
  const singleView = !!focused && !showAll;
  const visibleItems = singleView && focused ? [focused] : items;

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
          <>
            <View style={styles.list}>
              {visibleItems.map((medication) => (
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

            {singleView && items.length > 1 && (
              <Pressable
                onPress={() => setShowAll(true)}
                style={({ pressed }) => [styles.linkButton, pressed && styles.dim]}>
                <Text style={[styles.linkText, { color: accent }]}>
                  Show all medications ({items.length})
                </Text>
              </Pressable>
            )}
          </>
        )}

        {/* The sheet no longer closes itself after a log, so it needs a way
            out that isn't the backdrop. */}
        <Pressable
          onPress={onClose}
          style={({ pressed }) => [styles.doneButton, { borderColor: border }, pressed && styles.dim]}>
          <Text style={[styles.doneText, { color: text }]}>Done</Text>
        </Pressable>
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
  loggedNote: {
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
  linkButton: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  linkText: {
    fontSize: 14,
    fontWeight: '600',
  },
  doneButton: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  doneText: {
    fontSize: 16,
    fontWeight: '600',
  },
});
