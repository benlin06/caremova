import { useFocusEffect } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActiveActivitiesCard } from '@/components/shift/active-activities-card';
import { CareTeamStrip } from '@/components/shift/care-team-strip';
import { CoverageCard } from '@/components/shift/coverage-card';
import { FlagsList } from '@/components/shift/flags-list';
import { HandoffNoteCard } from '@/components/shift/handoff-note-card';
import { LogActivitySheet } from '@/components/shift/log-activity-sheet';
import { PatientHeader } from '@/components/shift/patient-header';
import { ShiftControl } from '@/components/shift/shift-control';
import { ShiftCorrectionSheet } from '@/components/shift/shift-correction-sheet';
import { StatusCard } from '@/components/shift/status-card';
import { TodaysMedicationsCard } from '@/components/shift/todays-medications-card';
import { Toast } from '@/components/ui/toast';
import { useActivityNames } from '@/hooks/use-activity-names';
import { useFlagPresets } from '@/hooks/use-flag-presets';
import type { MedicationLogStatus } from '@/hooks/use-medications';
import { useMyRole } from '@/hooks/use-my-role';
import { useShiftCoverage } from '@/hooks/use-shift-coverage';
import { useShiftScreen, type ActivitySession } from '@/hooks/use-shift-screen';
import { useThemeColor } from '@/hooks/use-theme-color';
import { useToast } from '@/hooks/use-toast';
import { useTodaysMedications } from '@/hooks/use-todays-medications';
import { formatDuration, formatRelativeShort } from '@/lib/format-time';
import { usePatientContext } from '@/lib/patient-context';
import { useResponsiveLayout } from '@/lib/responsive';

export function ShiftScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const background = useThemeColor({}, 'background');
  const muted = useThemeColor({}, 'muted');
  const accent = useThemeColor({}, 'accent');
  const { user, patient } = usePatientContext();
  const { role: myRole } = useMyRole(patient.id);
  const { isTwoColumn, splitContentWidthStyle } = useResponsiveLayout();
  const [shiftCorrectionVisible, setShiftCorrectionVisible] = useState(false);
  const [activitySheetVisible, setActivitySheetVisible] = useState(false);
  // Non-null when the sheet was opened to close out an activity already in
  // progress (from the ongoing card) rather than to log a new one.
  const [endingActivity, setEndingActivity] = useState<ActivitySession | null>(null);

  const {
    loading: dataLoading,
    handoffNote,
    openFlags,
    lastStatus,
    myShift,
    otherActiveShifts,
    activeSleep,
    activeActivities,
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
    startActivity,
    endActivity,
    logCompletedActivity,
    correctShiftEndTime,
  } = useShiftScreen(patient.id, user.id);
  // Single source of truth for today's medication statuses — the card and
  // the Log Medication sheet must share one instance so logging in the
  // sheet updates the card immediately.
  const medications = useTodaysMedications(patient.id);
  // Refetched on focus below: presets are added/edited on the Patient tab,
  // and this screen stays mounted across tab switches, so fetching once at
  // mount left a preset created after first load invisible in Check In.
  const { presets: flagPresets, refetch: refetchFlagPresets } = useFlagPresets(patient.id);
  // Quick-select chips for the activity name, built from this patient's own
  // history — so they need refetching whenever a new activity is logged.
  const { names: activityNames, refetch: refetchActivityNames } = useActivityNames(patient.id);
  // The calendar, surfaced where the caretakers actually are: open slots
  // nobody has claimed in the next couple of days, and my own claimed slot
  // if it's the one happening now.
  const {
    openSoon,
    myCurrentSlot,
    refetch: refetchCoverage,
    claimSlot,
  } = useShiftCoverage(patient.id, user.id);
  const { message, action, showToast } = useToast();
  // Only the roles that work shifts can claim one — same split RLS enforces
  // in scheduled_shift_update_carers.
  const canClaimShifts = myRole === 'primary_caretaker' || myRole === 'caretaker';

  // The Shift tab stays mounted when navigating away (same as
  // todays-medications-card.tsx / patient-profile-screen.tsx), so without
  // this, deleting/undoing an entry on the Patient tab's Activity Log would
  // leave "This shift so far" and "Last Status" stale until a full reload.
  useFocusEffect(
    useCallback(() => {
      refreshAll();
      refetchActivityNames();
      refetchFlagPresets();
      refetchCoverage();
    }, [refreshAll, refetchActivityNames, refetchFlagPresets, refetchCoverage])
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
        contentContainerStyle={[
          styles.content,
          splitContentWidthStyle,
          { paddingBottom: insets.bottom + 32 },
        ]}
        keyboardShouldPersistTaps="handled">
        <PatientHeader patient={patient} onPress={() => router.push('/patient')} />

        {/* On a desktop-width window the screen splits: what's going on with
            the patient on the left, what I can do about it on the right, both
            visible without scrolling. Below the breakpoint `columns` is a
            plain vertical stack and the order is exactly what it always was. */}
        <View style={isTwoColumn ? styles.columns : styles.stack}>
          <View style={isTwoColumn ? styles.column : styles.stack}>
            <View style={styles.section}>
              <HandoffNoteCard note={handoffNote} shiftSummary={isMyShift ? shiftSummary : null} />
              <FlagsList flags={openFlags} />
              <ActiveActivitiesCard
                activities={activeActivities}
                canEnd={isMyShift}
                onEnd={(activity) => {
                  setEndingActivity(activity);
                  setActivitySheetVisible(true);
                }}
              />
              <StatusCard lastStatus={lastStatus} />
            </View>

            <TodaysMedicationsCard
              items={medications.items}
              loading={medications.loading}
              refetch={medications.refetch}
            />
          </View>

          <View style={isTwoColumn ? styles.column : styles.stack}>
            <CareTeamStrip patientId={patient.id} />

            {/* Above the shift controls, not below: an uncovered slot is
                something to act on, and the person reading this screen is
                the one who can. */}
            <CoverageCard
              slots={openSoon}
              userId={user.id}
              canClaim={canClaimShifts}
              onClaim={claimSlot}
              onToast={showToast}
            />

            <ShiftControl
              userId={user.id}
              myShift={myShift}
              otherActiveShifts={otherActiveShifts}
              scheduledSlot={myCurrentSlot}
              medications={medications.items}
              medicationsLoading={medications.loading}
              refetchMedications={medications.refetch}
              onLogMedication={logMedication}
              onStartShift={startShift}
              onLogIntake={logIntake}
              onLogStatusCheck={logStatusCheck}
              onRaiseFlag={raiseFlag}
              flagPresets={flagPresets}
              draftHandoffSummary={draftHandoffSummary}
              onEndShift={endShift}
              onToast={showToast}
              activeSleep={activeSleep}
              onStartSleep={startSleep}
              onEndSleep={endSleep}
              onLogCompletedSleep={logCompletedSleep}
              onLogActivity={() => {
                setEndingActivity(null);
                setActivitySheetVisible(true);
              }}
            />

            {/* Correction entry point for Part A #7 — restricted to
                primary_caretaker to match shift_update_primary's RLS, which
                is the only role allowed to write to the shift table at all. */}
            {myRole === 'primary_caretaker' && lastEndedShift && (
              <Pressable
                onPress={() => setShiftCorrectionVisible(true)}
                hitSlop={8}
                style={({ pressed }) => [styles.lastShiftLink, pressed && styles.dim]}>
                <Text style={[styles.lastShiftLinkText, { color: muted }]}>
                  Last shift: {lastEndedShift.caretaker_name},{' '}
                  {formatDuration(lastEndedShift.started_at, new Date(lastEndedShift.ended_at))},
                  ended {formatRelativeShort(lastEndedShift.ended_at)}
                </Text>
                <Text style={[styles.lastShiftLinkAction, { color: accent }]}>Fix</Text>
              </Pressable>
            )}
          </View>
        </View>
      </ScrollView>
      <Toast message={message} action={action} />
      <LogActivitySheet
        visible={activitySheetVisible}
        endingActivity={endingActivity}
        suggestions={activityNames}
        onClose={() => setActivitySheetVisible(false)}
        onStart={async (name, startIso, notes) => {
          const result = await startActivity(name, startIso, notes);
          if (!result.error) {
            refetchActivityNames();
            showToast(`${name.trim()} started`);
          }
          return result;
        }}
        onEnd={async (activity, endIso, notes) => {
          const result = await endActivity(activity, endIso, notes);
          if (!result.error) showToast(`${activity.name} ended`);
          return result;
        }}
        onLogCompleted={async (name, startIso, endIso, notes) => {
          const result = await logCompletedActivity(name, startIso, endIso, notes);
          if (!result.error) {
            refetchActivityNames();
            showToast('Activity logged');
          }
          return result;
        }}
      />
      <ShiftCorrectionSheet
        visible={shiftCorrectionVisible}
        shift={lastEndedShift}
        onClose={() => setShiftCorrectionVisible(false)}
        onCorrectEndTime={async (newEndIso) => {
          const result = await correctShiftEndTime(newEndIso);
          if (!result.error) showToast('Shift end time updated');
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
  // The phone layout: one column, same 24px rhythm the ScrollView's own
  // `content` gap used to provide before the two-column split was added.
  stack: {
    gap: 24,
  },
  columns: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 28,
  },
  column: {
    flex: 1,
    gap: 24,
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
