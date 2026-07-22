import { useFocusEffect } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CareTeamStrip } from '@/components/shift/care-team-strip';
import { FlagsList } from '@/components/shift/flags-list';
import { HandoffNoteCard } from '@/components/shift/handoff-note-card';
import { PatientHeader } from '@/components/shift/patient-header';
import { ShiftControl } from '@/components/shift/shift-control';
import { StatusCard } from '@/components/shift/status-card';
import { TodaysMedicationsCard } from '@/components/shift/todays-medications-card';
import { Toast } from '@/components/ui/toast';
import type { MedicationLogStatus } from '@/hooks/use-medications';
import { useShiftScreen } from '@/hooks/use-shift-screen';
import { useThemeColor } from '@/hooks/use-theme-color';
import { useToast } from '@/hooks/use-toast';
import { useTodaysMedications } from '@/hooks/use-todays-medications';
import { usePatientContext } from '@/lib/patient-context';

export function ShiftScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const background = useThemeColor({}, 'background');
  const { user, patient } = usePatientContext();

  const {
    loading: dataLoading,
    handoffNote,
    openFlags,
    lastStatus,
    activeShift,
    activeSleep,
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
      </ScrollView>
      <Toast message={message} action={action} />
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
});
