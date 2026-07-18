import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { ActionTile } from '@/components/shift/action-tile';
import { CheckInSheet } from '@/components/shift/check-in-sheet';
import { EndShiftSheet } from '@/components/shift/end-shift-sheet';
import { LogIntakeSheet } from '@/components/shift/log-intake-sheet';
import { LogMedicationSheet } from '@/components/shift/log-medication-sheet';
import { useThemeColor } from '@/hooks/use-theme-color';
import type { MedicationLogStatus } from '@/hooks/use-medications';
import type { ActiveShift, CheckInStatus, Severity } from '@/hooks/use-shift-screen';
import type { MedicationToday } from '@/hooks/use-todays-medications';
import { formatDuration } from '@/lib/format-time';

type ShiftControlProps = {
  userId: string;
  activeShift: ActiveShift | null;
  isMyShift: boolean;
  medications: MedicationToday[];
  medicationsLoading: boolean;
  refetchMedications: () => void;
  onLogMedication: (
    medicationId: string,
    status: MedicationLogStatus,
    administeredBy: string,
    notes?: string
  ) => Promise<{ error: string | null }>;
  onStartShift: () => Promise<{ error: string | null }>;
  onLogIntake: (
    type: 'food' | 'fluid',
    amount: string,
    notes?: string
  ) => Promise<{ error: string | null }>;
  onLogStatusCheck: (
    status: CheckInStatus,
    notes?: string
  ) => Promise<{ error: string | null }>;
  onRaiseFlag: (severity: Severity, description: string) => Promise<{ error: string | null }>;
  draftHandoffSummary: () => string;
  onEndShift: (summary: string) => Promise<{ error: string | null }>;
  onToast: (message: string) => void;
};

export function ShiftControl({
  userId,
  activeShift,
  isMyShift,
  medications,
  medicationsLoading,
  refetchMedications,
  onLogMedication,
  onStartShift,
  onLogIntake,
  onLogStatusCheck,
  onRaiseFlag,
  draftHandoffSummary,
  onEndShift,
  onToast,
}: ShiftControlProps) {
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [endShiftVisible, setEndShiftVisible] = useState(false);
  const [medicationVisible, setMedicationVisible] = useState(false);
  const [intakeVisible, setIntakeVisible] = useState(false);
  const [checkInVisible, setCheckInVisible] = useState(false);
  const [, forceTick] = useState(0);

  const accent = useThemeColor({}, 'accent');
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const surface = useThemeColor({}, 'surface');
  const border = useThemeColor({}, 'border');
  const danger = useThemeColor({}, 'danger');

  useEffect(() => {
    if (!activeShift || !isMyShift) return;
    const id = setInterval(() => forceTick((n) => n + 1), 30000);
    return () => clearInterval(id);
  }, [activeShift, isMyShift]);

  if (activeShift && !isMyShift) {
    return (
      <View style={[styles.otherShift, { backgroundColor: surface, borderColor: border }]}>
        <Text style={[styles.otherShiftText, { color: text }]}>
          {activeShift.caretaker_name} is on shift
        </Text>
        <Text style={[styles.otherShiftMeta, { color: muted }]}>
          Started {formatDuration(activeShift.started_at)} ago
        </Text>
      </View>
    );
  }

  if (!activeShift) {
    return (
      <View style={styles.startWrap}>
        <Pressable
          onPress={async () => {
            setStarting(true);
            setStartError(null);
            const { error } = await onStartShift();
            setStarting(false);
            if (error) setStartError(error);
          }}
          disabled={starting}
          style={({ pressed }) => [
            styles.startButton,
            { backgroundColor: accent },
            (pressed || starting) && styles.dim,
          ]}>
          {starting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.startButtonText}>Start Shift</Text>
          )}
        </Pressable>
        {startError && <Text style={[styles.error, { color: danger }]}>{startError}</Text>}
      </View>
    );
  }

  return (
    <View style={styles.active}>
      <Text style={[styles.timer, { color: muted }]}>
        On shift · {formatDuration(activeShift.started_at)}
      </Text>

      <View style={styles.grid}>
        <ActionTile icon="pills.fill" label="Log Medication" onPress={() => setMedicationVisible(true)} />
        <ActionTile icon="drop.fill" label="Log Intake" onPress={() => setIntakeVisible(true)} />
        <ActionTile
          icon="checkmark.circle.fill"
          label="Check In"
          onPress={() => setCheckInVisible(true)}
          wide
        />
      </View>

      <Pressable
        onPress={() => setEndShiftVisible(true)}
        style={({ pressed }) => [styles.endButton, { borderColor: accent }, pressed && styles.dim]}>
        <Text style={[styles.endButtonText, { color: accent }]}>End Shift</Text>
      </Pressable>

      <EndShiftSheet
        visible={endShiftVisible}
        draft={draftHandoffSummary()}
        onClose={() => setEndShiftVisible(false)}
        onConfirm={async (summary) => {
          const result = await onEndShift(summary);
          if (!result.error) {
            setEndShiftVisible(false);
            onToast('Shift ended');
          }
          return result;
        }}
      />
      <LogMedicationSheet
        visible={medicationVisible}
        userId={userId}
        items={medications}
        loading={medicationsLoading}
        refetch={refetchMedications}
        logMedication={onLogMedication}
        onClose={() => setMedicationVisible(false)}
        onToast={onToast}
      />
      <LogIntakeSheet
        visible={intakeVisible}
        onClose={() => setIntakeVisible(false)}
        onConfirm={onLogIntake}
      />
      <CheckInSheet
        visible={checkInVisible}
        onClose={() => setCheckInVisible(false)}
        onConfirm={async (status, notes) => {
          const statusResult = await onLogStatusCheck(status, notes);
          if (statusResult.error) return statusResult;

          if (status === 'Concerning' || status === 'Urgent') {
            const severity: Severity = status === 'Urgent' ? 'high' : 'med';
            const description = notes || `Flagged via Check In: ${status}`;
            const flagResult = await onRaiseFlag(severity, description);
            if (flagResult.error) return flagResult;
          }

          onToast('Checked in');
          return { error: null };
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  startWrap: {
    gap: 8,
  },
  startButton: {
    borderRadius: 18,
    paddingVertical: 22,
    alignItems: 'center',
  },
  startButtonText: {
    color: '#fff',
    fontSize: 19,
    fontWeight: '700',
  },
  dim: {
    opacity: 0.7,
  },
  error: {
    fontSize: 14,
    textAlign: 'center',
  },
  otherShift: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
    padding: 18,
    alignItems: 'center',
    gap: 2,
  },
  otherShiftText: {
    fontSize: 16,
    fontWeight: '600',
  },
  otherShiftMeta: {
    fontSize: 13,
  },
  active: {
    gap: 14,
  },
  timer: {
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  endButton: {
    borderWidth: 2,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  endButtonText: {
    fontSize: 16,
    fontWeight: '700',
  },
});
