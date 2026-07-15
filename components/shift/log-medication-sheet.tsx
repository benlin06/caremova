import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import { PillSelect } from '@/components/ui/pill-select';
import { useThemeColor } from '@/hooks/use-theme-color';
import { useMedications, type MedicationLogStatus } from '@/hooks/use-medications';

type LogMedicationSheetProps = {
  visible: boolean;
  patientId: string;
  userId: string;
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
  loggedStatus,
  logging,
  onLog,
}: {
  medication: { id: string; name: string; dosage: string | null };
  loggedStatus: MedicationLogStatus | null;
  logging: boolean;
  onLog: (status: MedicationLogStatus) => void;
}) {
  const surface = useThemeColor({}, 'surface');
  const border = useThemeColor({}, 'border');
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');

  return (
    <View style={[styles.row, { backgroundColor: surface, borderColor: border }]}>
      <View style={styles.rowHeader}>
        <Text style={[styles.medName, { color: text }]}>{medication.name}</Text>
        {medication.dosage && (
          <Text style={[styles.medDosage, { color: muted }]}>{medication.dosage}</Text>
        )}
      </View>
      <PillSelect
        options={STATUS_OPTIONS}
        value={loggedStatus}
        onChange={onLog}
        disabled={logging}
      />
    </View>
  );
}

export function LogMedicationSheet({
  visible,
  patientId,
  userId,
  onClose,
  onToast,
}: LogMedicationSheetProps) {
  const { medications, loading, refetch, logMedication } = useMedications(patientId);
  const [loggedStatuses, setLoggedStatuses] = useState<Record<string, MedicationLogStatus>>({});
  const [loggingId, setLoggingId] = useState<string | null>(null);

  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');

  useEffect(() => {
    if (visible) {
      refetch();
      setLoggedStatuses({});
    }
  }, [visible, refetch]);

  const handleLog = async (medicationId: string, medicationName: string, status: MedicationLogStatus) => {
    setLoggingId(medicationId);
    const { error } = await logMedication(medicationId, status, userId);
    setLoggingId(null);
    if (error) {
      onToast(`Couldn't log: ${error}`);
      return;
    }
    setLoggedStatuses((prev) => ({ ...prev, [medicationId]: status }));
    onToast(`${medicationName} logged as ${status}`);
  };

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={styles.content}>
        <Text style={[styles.title, { color: text }]}>Log Medication</Text>
        {loading ? (
          <ActivityIndicator />
        ) : medications.length === 0 ? (
          <Text style={[styles.empty, { color: muted }]}>
            No medications yet — add one from the Patient tab.
          </Text>
        ) : (
          <View style={styles.list}>
            {medications.map((medication) => (
              <MedicationRow
                key={medication.id}
                medication={medication}
                loggedStatus={loggedStatuses[medication.id] ?? null}
                logging={loggingId === medication.id}
                onLog={(status) => handleLog(medication.id, medication.name, status)}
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
  medName: {
    fontSize: 16,
    fontWeight: '600',
  },
  medDosage: {
    fontSize: 13,
  },
});
