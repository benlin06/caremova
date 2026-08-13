import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import { PillSelect } from '@/components/ui/pill-select';
import { useThemeColor } from '@/hooks/use-theme-color';
import type { MedicationLogStatus } from '@/hooks/use-medications';
import type { MedicationToday } from '@/hooks/use-todays-medications';
import { MEDICATION_STATUS_LABEL } from '@/lib/care-report';
import { formatClock } from '@/lib/format-time';
import { formatSlotLabel, type DoseSlot } from '@/lib/medication-schedule';

type LogMedicationSheetProps = {
  visible: boolean;
  userId: string;
  items: MedicationToday[];
  loading: boolean;
  // Set when the sheet was opened from a specific row in Today's
  // Medications rather than from the Log Medication tile: that dose is the
  // only one shown, so the tap lands straight in its flow instead of in a
  // list the caretaker has to find it in again. The rest stay one tap away
  // — see "Show all medications" below.
  focusDoseId: string | null;
  refetch: () => void;
  logMedication: (
    medicationId: string,
    slot: DoseSlot,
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

function MedicationDoseRow({
  dose,
  selected,
  onSelectedChange,
  notes,
  onNotesChange,
  disabled,
}: {
  dose: MedicationToday;
  selected: MedicationLogStatus | null;
  onSelectedChange: (status: MedicationLogStatus | null) => void;
  notes: string;
  onNotesChange: (text: string) => void;
  disabled: boolean;
}) {
  const surface = useThemeColor({}, 'surface');
  const border = useThemeColor({}, 'border');
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const accent = useThemeColor({}, 'accent');
  const warning = useThemeColor({}, 'warning');

  const showTime = dose.multipleDosesToday && dose.time !== null;

  return (
    <View style={[styles.row, { backgroundColor: surface, borderColor: border }]}>
      <View style={styles.rowHeader}>
        <Text style={[styles.medName, { color: text }]}>
          {dose.name}
          {showTime ? ` · ${formatSlotLabel(dose.time)}` : ''}
        </Text>
        {dose.dosage && <Text style={[styles.medDosage, { color: muted }]}>{dose.dosage}</Text>}
      </View>
      {!dose.dueToday && (
        <Text style={[styles.hintText, { color: warning }]}>
          Not scheduled today{dose.frequencyLabel ? ` (${dose.frequencyLabel})` : ''}
        </Text>
      )}
      {dose.needsTimeReview && (
        <Text style={[styles.hintText, { color: warning }]}>
          No specific dose time set yet — update this medication to add one.
        </Text>
      )}
      {/* Selecting here only stages a status for the sheet's single Log
          action at the bottom — nothing is written until that's pressed.
          A dose already logged today still shows what happened so far. */}
      {dose.status !== 'pending' && dose.loggedAt && (
        <Text style={[styles.loggedNote, { color: accent }]}>
          {MEDICATION_STATUS_LABEL[dose.status]} at {formatClock(dose.loggedAt)}
        </Text>
      )}
      <PillSelect
        options={STATUS_OPTIONS}
        value={selected}
        onChange={onSelectedChange}
        disabled={disabled}
        allowDeselect
      />
      {selected && (
        <TextInput
          style={[styles.notesInput, { color: text, borderColor: border }]}
          placeholder="Notes (optional)"
          placeholderTextColor={muted}
          value={notes}
          onChangeText={onNotesChange}
          editable={!disabled}
        />
      )}
    </View>
  );
}

export function LogMedicationSheet({
  visible,
  userId,
  items,
  loading,
  focusDoseId,
  refetch,
  logMedication,
  onClose,
  onToast,
}: LogMedicationSheetProps) {
  // Staged, not written — nothing hits the database until the single Log
  // action below is pressed. Never prefilled from a dose's current status:
  // picking a pill is always something the caretaker chose to do this time,
  // which is what lets "already logged" detection below stay simple (any
  // selection on an already-logged dose is, by definition, a second entry).
  const [selections, setSelections] = useState<Record<string, MedicationLogStatus | null>>({});
  const [notesByDose, setNotesByDose] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  // Non-null while confirming a Log press that would add to one or more
  // doses that already have a status recorded today — see handleLogPress.
  const [conflicts, setConflicts] = useState<MedicationToday[] | null>(null);
  // Only meaningful while focusDoseId is set — the escape hatch from the
  // single-dose view back to the whole list.
  const [showAll, setShowAll] = useState(false);

  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const accent = useThemeColor({}, 'accent');

  useEffect(() => {
    if (visible) {
      refetch();
      setSelections({});
      setNotesByDose({});
      setConflicts(null);
      setShowAll(false);
    }
  }, [visible, refetch]);

  const focused = focusDoseId ? items.find((dose) => dose.id === focusDoseId) ?? null : null;
  // A focused dose that's since gone (medication deleted, day rolled over)
  // falls back to the full list rather than to an empty sheet.
  const singleView = !!focused && !showAll;
  const visibleItems = singleView && focused ? [focused] : items;

  const selectedDoses = visibleItems.filter((dose) => !!selections[dose.id]);

  const commit = async (toLog: MedicationToday[]) => {
    setSubmitting(true);
    for (const dose of toLog) {
      const status = selections[dose.id];
      if (!status) continue;
      const { error } = await logMedication(dose.medicationId, dose.time, status, userId, notesByDose[dose.id]);
      if (error) {
        setSubmitting(false);
        setConflicts(null);
        onToast(`Couldn't log ${dose.name}: ${error}`);
        return;
      }
    }
    setSubmitting(false);
    setConflicts(null);
    onToast(
      toLog.length === 1
        ? `${toLog[0].name} logged as ${selections[toLog[0].id]}`
        : `${toLog.length} medications logged`
    );
    // Matches the prior single-action behavior: once the log actually
    // happens, the sheet's job is done.
    onClose();
  };

  const handleLogPress = () => {
    if (selectedDoses.length === 0 || submitting) return;
    // A dose whose status isn't 'pending' already has an entry for today —
    // logging another one for the same slot is exactly the "doesn't match
    // the expected schedule" case worth a confirmation, not a hard block.
    const conflicting = selectedDoses.filter((dose) => dose.status !== 'pending');
    if (conflicting.length > 0) {
      setConflicts(conflicting);
      return;
    }
    commit(selectedDoses);
  };

  if (conflicts) {
    return (
      <BottomSheet visible={visible} onClose={onClose}>
        <View style={styles.content}>
          <Text style={[styles.title, { color: text }]}>Already logged today</Text>
          <Text style={[styles.subtitle, { color: muted }]}>
            {conflicts.length === 1
              ? "This dose already has a status recorded. Logging again adds another entry — it doesn't replace the first one."
              : "These doses already have a status recorded. Logging again adds another entry for each — it doesn't replace the first one."}
          </Text>
          <View style={styles.list}>
            {conflicts.map((dose) => (
              <View key={dose.id} style={[styles.conflictRow, { borderColor: border }]}>
                <Text style={[styles.medName, { color: text }]}>
                  {dose.name}
                  {dose.multipleDosesToday && dose.time !== null ? ` · ${formatSlotLabel(dose.time)}` : ''}
                </Text>
                <Text style={[styles.hintText, { color: muted }]}>
                  Currently {MEDICATION_STATUS_LABEL[dose.status as MedicationLogStatus]}
                  {dose.loggedAt ? ` at ${formatClock(dose.loggedAt)}` : ''} — logging as{' '}
                  {MEDICATION_STATUS_LABEL[selections[dose.id]!]}
                </Text>
              </View>
            ))}
          </View>
          <Pressable
            onPress={() => commit(selectedDoses)}
            disabled={submitting}
            style={({ pressed }) => [
              styles.logButton,
              { backgroundColor: accent },
              (pressed || submitting) && styles.dim,
            ]}>
            {submitting ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.logButtonText}>Log Anyway</Text>}
          </Pressable>
          <Pressable
            onPress={() => setConflicts(null)}
            disabled={submitting}
            style={({ pressed }) => [styles.doneButton, { borderColor: border }, (pressed || submitting) && styles.dim]}>
            <Text style={[styles.doneText, { color: text }]}>Go Back</Text>
          </Pressable>
        </View>
      </BottomSheet>
    );
  }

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
              {visibleItems.map((dose) => (
                <MedicationDoseRow
                  key={dose.id}
                  dose={dose}
                  selected={selections[dose.id] ?? null}
                  onSelectedChange={(status) =>
                    setSelections((prev) => ({ ...prev, [dose.id]: status }))
                  }
                  notes={notesByDose[dose.id] ?? ''}
                  onNotesChange={(value) => setNotesByDose((prev) => ({ ...prev, [dose.id]: value }))}
                  disabled={submitting}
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

        {/* One commit for everything selected above, rather than a Log
            button per row — closes the sheet once it succeeds. */}
        <Pressable
          onPress={handleLogPress}
          disabled={submitting || selectedDoses.length === 0}
          style={({ pressed }) => [
            styles.logButton,
            { backgroundColor: accent },
            (pressed || submitting || selectedDoses.length === 0) && styles.dim,
          ]}>
          {submitting ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <Text style={styles.logButtonText}>
              {selectedDoses.length > 1 ? `Log ${selectedDoses.length} Medications` : 'Log'}
            </Text>
          )}
        </Pressable>

        <Pressable
          onPress={onClose}
          disabled={submitting}
          style={({ pressed }) => [styles.doneButton, { borderColor: border }, (pressed || submitting) && styles.dim]}>
          <Text style={[styles.doneText, { color: text }]}>Cancel</Text>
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
  subtitle: {
    fontSize: 14,
    lineHeight: 19,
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
  conflictRow: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  hintText: {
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
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 4,
  },
  dim: {
    opacity: 0.6,
  },
  logButtonText: {
    color: '#fff',
    fontSize: 16,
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
  },
  doneText: {
    fontSize: 16,
    fontWeight: '600',
  },
});
