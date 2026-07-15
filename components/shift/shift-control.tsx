import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { ActionTile } from '@/components/shift/action-tile';
import { EndShiftSheet } from '@/components/shift/end-shift-sheet';
import { LogIntakeSheet } from '@/components/shift/log-intake-sheet';
import { LogMedicationSheet } from '@/components/shift/log-medication-sheet';
import { RaiseFlagSheet } from '@/components/shift/raise-flag-sheet';
import { useThemeColor } from '@/hooks/use-theme-color';
import type { ActiveShift, Severity } from '@/hooks/use-shift-screen';
import { formatDuration } from '@/lib/format-time';

type ShiftControlProps = {
  patientId: string;
  userId: string;
  activeShift: ActiveShift | null;
  isMyShift: boolean;
  onStartShift: () => Promise<{ error: string | null }>;
  onLogLastKnownWell: () => Promise<{ error: string | null }>;
  onLogIntake: (type: 'food' | 'fluid', amount: string) => Promise<{ error: string | null }>;
  onRaiseFlag: (severity: Severity, description: string) => Promise<{ error: string | null }>;
  draftHandoffSummary: () => string;
  onEndShift: (summary: string) => Promise<{ error: string | null }>;
  onToast: (message: string) => void;
};

export function ShiftControl({
  patientId,
  userId,
  activeShift,
  isMyShift,
  onStartShift,
  onLogLastKnownWell,
  onLogIntake,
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
  const [flagVisible, setFlagVisible] = useState(false);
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
          label="Log LKW"
          onPress={async () => {
            const { error } = await onLogLastKnownWell();
            onToast(error ? `Couldn't log: ${error}` : 'Last known well logged');
          }}
        />
        <ActionTile icon="flag.fill" label="Raise a Flag" onPress={() => setFlagVisible(true)} />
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
        patientId={patientId}
        userId={userId}
        onClose={() => setMedicationVisible(false)}
        onToast={onToast}
      />
      <LogIntakeSheet
        visible={intakeVisible}
        onClose={() => setIntakeVisible(false)}
        onConfirm={onLogIntake}
      />
      <RaiseFlagSheet
        visible={flagVisible}
        onClose={() => setFlagVisible(false)}
        onConfirm={onRaiseFlag}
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
