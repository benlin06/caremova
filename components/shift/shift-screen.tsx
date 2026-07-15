import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FlagsList } from '@/components/shift/flags-list';
import { HandoffNoteCard } from '@/components/shift/handoff-note-card';
import { LkwCard } from '@/components/shift/lkw-card';
import { PatientHeader } from '@/components/shift/patient-header';
import { ShiftControl } from '@/components/shift/shift-control';
import { Toast } from '@/components/ui/toast';
import { useShiftScreen } from '@/hooks/use-shift-screen';
import { useThemeColor } from '@/hooks/use-theme-color';
import { useToast } from '@/hooks/use-toast';
import { usePatientContext } from '@/lib/patient-context';

export function ShiftScreen() {
  const insets = useSafeAreaInsets();
  const background = useThemeColor({}, 'background');
  const { user, patient } = usePatientContext();

  const {
    loading: dataLoading,
    handoffNote,
    openFlags,
    lastKnownWell,
    activeShift,
    isMyShift,
    startShift,
    endShift,
    logLastKnownWell,
    draftHandoffSummary,
    logIntake,
    raiseFlag,
  } = useShiftScreen(patient.id, user.id);
  const { message, showToast } = useToast();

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
        <PatientHeader patient={patient} />

        <View style={styles.section}>
          <HandoffNoteCard note={handoffNote} />
          <FlagsList flags={openFlags} />
          <LkwCard lastKnownWell={lastKnownWell} />
        </View>

        <ShiftControl
          patientId={patient.id}
          userId={user.id}
          activeShift={activeShift}
          isMyShift={isMyShift}
          onStartShift={startShift}
          onLogLastKnownWell={logLastKnownWell}
          onLogIntake={logIntake}
          onRaiseFlag={raiseFlag}
          draftHandoffSummary={draftHandoffSummary}
          onEndShift={endShift}
          onToast={showToast}
        />
      </ScrollView>
      <Toast message={message} />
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
