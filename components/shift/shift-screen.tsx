import { useFocusEffect } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CareTeamStrip } from '@/components/shift/care-team-strip';
import { FlagsList } from '@/components/shift/flags-list';
import { HandoffNoteCard } from '@/components/shift/handoff-note-card';
import { PatientHeader } from '@/components/shift/patient-header';
import { ShiftControl } from '@/components/shift/shift-control';
import { ShiftCorrectionSheet } from '@/components/shift/shift-correction-sheet';
import { StatusCard } from '@/components/shift/status-card';
import { TodaysMedicationsCard } from '@/components/shift/todays-medications-card';
import { Toast } from '@/components/ui/toast';
import type { MedicationLogStatus } from '@/hooks/use-medications';
import { useMyRole } from '@/hooks/use-my-role';
import { useShiftScreen } from '@/hooks/use-shift-screen';
import { useThemeColor } from '@/hooks/use-theme-color';
import { useToast } from '@/hooks/use-toast';
import { useTodaysMedications } from '@/hooks/use-todays-medications';
import { formatDuration, formatRelativeShort } from '@/lib/format-time';
import { usePatientContext } from '@/lib/patient-context';

export function ShiftScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const background = useThemeColor({}, 'background');
  const muted = useThemeColor({}, 'muted');
  const accent = useThemeColor({}, 'accent');
  const { user, patient } = usePatientContext();
  const { role: myRole } = useMyRole(patient.id);
  const [shiftCorrectionVisible, setShiftCorrectionVisible] = useState(false);

  const {
    loading: dataLoading,
    handoffNote,
    openFlags,
    lastStatus,
    activeShift,
    activeSleep,
    lastEndedShift,
    isMyShift,
    shiftSummary,
    refreshAll,
    refreshShiftActivity,
    startShift,
    endShift,
    draftHandoffSummary,
    logIntake,
    logStatusCheck,
    raiseFlag,
    startSleep,
    endSleep,
    logCompletedSleep,
    reopenLastShift,
    correctShiftEndTime,
  } = useShiftScreen(patient.id, user.id);
  // Single source of truth for today's medication statuses — the card and
  // the Log Medication sheet must share one instance so logging in the
  // sheet updates the card immediately.
  const medications = useTodaysMedications(patient.id);
  const { message, action, showToast } = useToast();

  // The Shift tab stays mounted when navigating away (same as
  // todays-medications-card.tsx / patient-profile-screen.tsx), so without
  // this, deleting/undoing an entry on the Patient tab's Activity Log would
  // leave "This shift so far" and "Last Status" stale until a full reload.
  useFocusEffect(
    useCallback(() => {
      refreshAll();
    }, [refreshAll])
  );

  const logMedication = async (
    medicationId: string,
    status: MedicationLogStatus,
    administeredBy: string,
    notes?: string
  ) => {
    const result = await medications.logMedication(medicationId, status, administeredBy, notes);
    if (!result.error) refreshShiftActivity();
    return result;
  };

  if (dataLoading) {
    return (
      <View style={[styles.centered, { backgroundColor: background }]}>
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: background, paddingTop: insets.top }]}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
        keyboardShouldPersistTaps="handled">
        <PatientHeader patient={patient} onPress={() => router.push('/patient')} />

        <View style={styles.section}>
          <HandoffNoteCard note={handoffNote} shiftSummary={isMyShift ? shiftSummary : null} />
          <FlagsList flags={openFlags} />
          <StatusCard lastStatus={lastStatus} />
        </View>

        <TodaysMedicationsCard
          items={medications.items}
          loading={medications.loading}
          refetch={medications.refetch}
        />
        <CareTeamStrip patientId={patient.id} />

        <ShiftControl
          userId={user.id}
          activeShift={activeShift}
          isMyShift={isMyShift}
          medications={medications.items}
          medicationsLoading={medications.loading}
          refetchMedications={medications.refetch}
          onLogMedication={logMedication}
          onStartShift={startShift}
          onLogIntake={logIntake}
          onLogStatusCheck={logStatusCheck}
          onRaiseFlag={raiseFlag}
          draftHandoffSummary={draftHandoffSummary}
          onEndShift={endShift}
          onToast={showToast}
          activeSleep={activeSleep}
          onStartSleep={startSleep}
          onEndSleep={endSleep}
          onLogCompletedSleep={logCompletedSleep}
        />

        {/* Correction entry point for Part A #7 — restricted to
            primary_caretaker to match shift_update_primary's RLS, which is
            the only role allowed to write to the shift table at all. */}
        {myRole === 'primary_caretaker' && lastEndedShift && (
          <Pressable
            onPress={() => setShiftCorrectionVisible(true)}
            hitSlop={8}
            style={({ pressed }) => [styles.lastShiftLink, pressed && styles.dim]}>
            <Text style={[styles.lastShiftLinkText, { color: muted }]}>
              Last shift: {lastEndedShift.caretaker_name},{' '}
              {formatDuration(lastEndedShift.started_at, new Date(lastEndedShift.ended_at))}, ended{' '}
              {formatRelativeShort(lastEndedShift.ended_at)}
            </Text>
            <Text style={[styles.lastShiftLinkAction, { color: accent }]}>Fix</Text>
          </Pressable>
        )}
      </ScrollView>
      <Toast message={message} action={action} />
      <ShiftCorrectionSheet
        visible={shiftCorrectionVisible}
        shift={lastEndedShift}
        canReopen={!activeShift}
        onClose={() => setShiftCorrectionVisible(false)}
        onCorrectEndTime={async (newEndIso) => {
          const result = await correctShiftEndTime(newEndIso);
          if (!result.error) showToast('Shift end time updated');
          return result;
        }}
        onReopen={async () => {
          const result = await reopenLastShift();
          if (!result.error) showToast('Shift reopened');
          return result;
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 24,
  },
  section: {
    gap: 12,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lastShiftLink: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: -8,
  },
  lastShiftLinkText: {
    flexShrink: 1,
    fontSize: 12,
  },
  lastShiftLinkAction: {
    fontSize: 13,
    fontWeight: '600',
  },
  dim: {
    opacity: 0.6,
  },
});
