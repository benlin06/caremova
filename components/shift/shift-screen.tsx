import { useFocusEffect } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActiveActivitiesCard } from '@/components/shift/active-activities-card';
import { CareTeamStrip } from '@/components/shift/care-team-strip';
import { CoverageCard } from '@/components/shift/coverage-card';
import { FlagsList } from '@/components/shift/flags-list';
import { HandoffNoteCard } from '@/components/shift/handoff-note-card';
import { LogActivitySheet } from '@/components/shift/log-activity-sheet';
import { LogMedicationSheet } from '@/components/shift/log-medication-sheet';
import { PatientHeader } from '@/components/shift/patient-header';
import { ShiftControl } from '@/components/shift/shift-control';
import { ShiftCorrectionSheet } from '@/components/shift/shift-correction-sheet';
import { StatusCard } from '@/components/shift/status-card';
import { TodaysMedicationsCard } from '@/components/shift/todays-medications-card';
import { Toast } from '@/components/ui/toast';
import { useActivityNames } from '@/hooks/use-activity-names';
import { useFlagPresets } from '@/hooks/use-flag-presets';
import { useIntakeItems } from '@/hooks/use-intake-items';
import type { MedicationLogStatus } from '@/hooks/use-medications';
import { useMyCapabilities } from '@/hooks/use-my-capabilities';
import { useMyRole } from '@/hooks/use-my-role';
import { useShiftCoverage } from '@/hooks/use-shift-coverage';
import { useShiftScreen, type ActivitySession } from '@/hooks/use-shift-screen';
import { useThemeColor } from '@/hooks/use-theme-color';
import { useToast } from '@/hooks/use-toast';
import { useTodaysMedications } from '@/hooks/use-todays-medications';
import { formatDuration, formatRelativeShort } from '@/lib/format-time';
import type { DoseSlot } from '@/lib/medication-schedule';
import { usePatientContext } from '@/lib/patient-context';
import { roleLogsDirectly, roleWorksShifts } from '@/lib/roles';
import { useResponsiveLayout } from '@/lib/responsive';

export function ShiftScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const background = useThemeColor({}, 'background');
  const muted = useThemeColor({}, 'muted');
  const accent = useThemeColor({}, 'accent');
  const { user, patient } = usePatientContext();
  const { role: myRole, loading: myRoleLoading } = useMyRole(patient.id);
  const {
    capabilities,
    loading: capabilitiesLoading,
    refetch: refetchCapabilities,
  } = useMyCapabilities(patient.id);
  const { isTwoColumn, splitContentWidthStyle } = useResponsiveLayout();
  const [shiftCorrectionVisible, setShiftCorrectionVisible] = useState(false);
  const [activitySheetVisible, setActivitySheetVisible] = useState(false);
  // Non-null when the sheet was opened to close out an activity already in
  // progress (from the ongoing card) rather than to log a new one.
  const [endingActivity, setEndingActivity] = useState<ActivitySession | null>(null);
  const [medicationSheetVisible, setMedicationSheetVisible] = useState(false);
  // Non-null when the sheet was opened from a row in Today's Medications
  // rather than from the Log Medication tile — see LogMedicationSheet's
  // focusDoseId.
  const [focusDoseId, setFocusDoseId] = useState<string | null>(null);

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
    shiftEntries,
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
  // The same idea for the food/fluid item field — refetched after each
  // intake so a newly typed item is a chip the next time the sheet opens.
  const { items: intakeItems, refetch: refetchIntakeItems } = useIntakeItems(patient.id);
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
  // Anyone on the care team can pick up an open slot — matching
  // scheduled_shift_update_members. For a family member that claim is more
  // than a rota entry: it's the one thing that turns the shift flow on for
  // them, for those hours (has_claimed_slot_now, mirrored by myCurrentSlot
  // below). myRole is null only while my_role() is in flight.
  const canClaimShifts = myRole !== null;
  // Start Shift is offered to the rota roles, and to anyone holding a claimed
  // slot that covers right now — the client half of
  // shift_insert_shift_workers. myCurrentSlot uses the same 60-minute lead as
  // has_claimed_slot_now, so the button and the policy agree on when a slot
  // counts as current. can_log_care gates this too now (see
  // 20260813000000_patient_role_settings.sql) — primary_caretaker's own
  // capabilities.canLogCare is always true, so this is a no-op for them.
  const canStartShift = (roleWorksShifts(myRole) || !!myCurrentSlot) && capabilities.canLogCare;
  // Family logs without any shift around it — the tiles are always there.
  const canLogWithoutShift = roleLogsDirectly(myRole) && capabilities.canLogCare;

  // The Shift tab stays mounted when navigating away (same as
  // todays-medications-card.tsx / patient-profile-screen.tsx), so without
  // this, deleting/undoing an entry on the Patient tab's Activity Log would
  // leave "This shift so far" and "Last Status" stale until a full reload.
  useFocusEffect(
    useCallback(() => {
      refreshAll();
      refetchActivityNames();
      refetchIntakeItems();
      refetchFlagPresets();
      refetchCoverage();
      // A primary_caretaker can change my can_log_care from the Permissions
      // screen on another device while I'm mid-session — refetching on
      // focus is what makes that revoke actually hide the action tiles here
      // rather than waiting for a reload (the RLS side takes effect
      // immediately regardless; this just keeps the UI honest about it).
      refetchCapabilities();
    }, [
      refreshAll,
      refetchActivityNames,
      refetchIntakeItems,
      refetchFlagPresets,
      refetchCoverage,
      refetchCapabilities,
    ])
  );

  // Explicit pull-to-refresh alongside the on-focus refetch above — for
  // forcing a reload without leaving and returning to this tab (the
  // shortest path once a shift's already the one you're looking at).
  const [refreshing, setRefreshing] = useState(false);
  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([
      refreshAll(),
      refetchActivityNames(),
      refetchIntakeItems(),
      refetchFlagPresets(),
      refetchCoverage(),
      refetchCapabilities(),
      medications.refetch(),
    ]);
    setRefreshing(false);
  }, [
    refreshAll,
    refetchActivityNames,
    refetchIntakeItems,
    refetchFlagPresets,
    refetchCoverage,
    refetchCapabilities,
    medications,
  ]);

  const logMedication = async (
    medicationId: string,
    slot: DoseSlot,
    status: MedicationLogStatus,
    administeredBy: string,
    notes?: string
  ) => {
    const result = await medications.logMedication(medicationId, slot, status, administeredBy, notes);
    if (!result.error) refreshShiftActivity();
    return result;
  };

  // The same gate ShiftControl applies to its action tiles: on my own shift,
  // or a role that logs without one. Rows in Today's Medications are only
  // tappable when it holds, and the sheet is only mounted then. Re-checking
  // capabilities.canLogCare here too (not just inside canLogWithoutShift)
  // covers the case where it's revoked mid-shift: isMyShift alone would
  // otherwise keep the tiles up even though every insert they'd produce is
  // now rejected by RLS — see the migration's can_log_care section.
  const canLogNow = capabilities.canLogCare && (isMyShift || canLogWithoutShift);

  // Waits on the role and capabilities too, not just the data. Which
  // controls belong on this screen is now a function of both — Start Shift
  // for the rota, the action tiles for family — so rendering before
  // my_role()/my_capabilities() land would show one shape and then swap it
  // a moment later.
  if (dataLoading || myRoleLoading || capabilitiesLoading) {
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
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={accent} />
        }>
        <PatientHeader patient={patient} onPress={() => router.push('/patient')} />

        {/* On a desktop-width window the screen splits: what's going on with
            the patient on the left, what I can do about it on the right, both
            visible without scrolling. Below the breakpoint `columns` is a
            plain vertical stack and the order is exactly what it always was. */}
        <View style={isTwoColumn ? styles.columns : styles.stack}>
          <View style={isTwoColumn ? styles.column : styles.stack}>
            <View style={styles.section}>
              <HandoffNoteCard
                note={handoffNote}
                shiftSummary={isMyShift ? shiftSummary : null}
                shiftEntries={shiftEntries}
              />
              <FlagsList flags={openFlags} />
              <ActiveActivitiesCard
                activities={activeActivities}
                canEnd={canLogNow}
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
              onQuickLog={
                canLogNow
                  ? (dose) => {
                      setFocusDoseId(dose.id);
                      setMedicationSheetVisible(true);
                    }
                  : undefined
              }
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
              myShift={myShift}
              otherActiveShifts={otherActiveShifts}
              canStartShift={canStartShift}
              canLogWithoutShift={canLogWithoutShift}
              canLogCare={capabilities.canLogCare}
              scheduledSlot={myCurrentSlot}
              onStartShift={startShift}
              intakeItemSuggestions={intakeItems}
              onLogIntake={async (type, amount, item, notes) => {
                const result = await logIntake(type, amount, item, notes);
                if (!result.error) refetchIntakeItems();
                return result;
              }}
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
              onLogMedication={() => {
                setFocusDoseId(null);
                setMedicationSheetVisible(true);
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
      {/* Mounted here rather than inside ShiftControl because two things
          open it: the Log Medication tile, and a row in Today's
          Medications (which passes that medication as the focus). */}
      {canLogNow && (
        <LogMedicationSheet
          visible={medicationSheetVisible}
          userId={user.id}
          items={medications.items}
          loading={medications.loading}
          focusDoseId={focusDoseId}
          refetch={medications.refetch}
          logMedication={logMedication}
          onClose={() => setMedicationSheetVisible(false)}
          onToast={showToast}
        />
      )}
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
