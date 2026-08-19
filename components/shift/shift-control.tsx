import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { ActionTile } from '@/components/shift/action-tile';
import { CheckInSheet } from '@/components/shift/check-in-sheet';
import { EndShiftSheet } from '@/components/shift/end-shift-sheet';
import { LogIntakeSheet } from '@/components/shift/log-intake-sheet';
import { LogSleepSheet } from '@/components/shift/log-sleep-sheet';
import { useThemeColor } from '@/hooks/use-theme-color';
import type { FlagPreset } from '@/hooks/use-flag-presets';
import type { ActiveShift, CheckInStatus, Severity, SleepSession } from '@/hooks/use-shift-screen';
import type { CoverageSlot } from '@/hooks/use-shift-coverage';
import { formatSlotTimeRange } from '@/lib/calendar';
import { formatDuration, formatRelativeShort } from '@/lib/format-time';

// When a shift has run long enough that "did you forget to end this?" is a
// more likely explanation than "they're still working". Twelve hours is past
// any ordinary rostered block, including the long overnight ones, so it
// doesn't fire on a normal day — the aim is a nudge people take seriously
// when it does appear, not one they learn to swipe past.
const LONG_SHIFT_HOURS = 12;

type ShiftControlProps = {
  // My own open shift, if I have one. Someone else being on shift no longer
  // stands in the way of starting mine — see otherActiveShifts.
  myShift: ActiveShift | null;
  otherActiveShifts: ActiveShift[];
  // Whether Start Shift is offered at all: true for the roles that work the
  // rota, and for anyone currently holding a claimed calendar slot. Both are
  // resolved by the caller (shift-screen.tsx) — this component only renders
  // the answer.
  canStartShift: boolean;
  // 'family': logs anything at any moment with no shift around it. The action
  // tiles show whether or not a shift is running, and no Start/End Shift
  // control appears unless canStartShift also happens to be true (a claimed
  // slot).
  canLogWithoutShift: boolean;
  // Whether my role currently has the can_log_care capability at all (see
  // 20260813000000_patient_role_settings.sql) — checked again here, on top
  // of canStartShift/canLogWithoutShift already folding it in, so the
  // action tiles disappear immediately if it's revoked mid-shift instead of
  // staying up (via myShift still being true) and failing at the RLS layer
  // the next time one is tapped.
  canLogCare: boolean;
  // The calendar slot I claimed that covers right now (or starts within the
  // hour), if any. See useShiftCoverage — a claimed slot and the shift it
  // stands for used to be two unconnected screens.
  scheduledSlot: CoverageSlot | null;
  onStartShift: () => Promise<{ error: string | null }>;
  // Food/fluid quick-select chips, newest-used first — the same
  // history-derived idea the activity name field uses.
  intakeItemSuggestions: string[];
  onLogIntake: (
    type: 'food' | 'fluid',
    amount: string,
    item?: string,
    notes?: string
  ) => Promise<{ error: string | null }>;
  onLogStatusCheck: (
    status: CheckInStatus,
    notes?: string
  ) => Promise<{ error: string | null; id: string | null }>;
  onRaiseFlag: (
    severity: Severity,
    description: string,
    sourceStatusCheckId?: string
  ) => Promise<{ error: string | null }>;
  flagPresets: FlagPreset[];
  draftHandoffSummary: () => string;
  onEndShift: (summary: string) => Promise<{ error: string | null }>;
  onToast: (message: string) => void;
  activeSleep: SleepSession | null;
  onStartSleep: (startIso: string, notes?: string) => Promise<{ error: string | null }>;
  onEndSleep: (endIso: string, notes?: string) => Promise<{ error: string | null }>;
  onLogCompletedSleep: (startIso: string, endIso: string, notes?: string) => Promise<{ error: string | null }>;
  // The Log Activity sheet is owned by ShiftScreen rather than this
  // component, because the ongoing-activity card up there opens the same
  // sheet to end an activity — one sheet, two entry points.
  onLogActivity: () => void;
  // Log Medication is owned up there for the same reason: a row in Today's
  // Medications opens it on that one medication, and two copies of the
  // sheet would be two copies of its state.
  onLogMedication: () => void;
};

export function ShiftControl({
  myShift,
  otherActiveShifts,
  canStartShift,
  canLogWithoutShift,
  canLogCare,
  scheduledSlot,
  onStartShift,
  intakeItemSuggestions,
  onLogIntake,
  onLogStatusCheck,
  onRaiseFlag,
  flagPresets,
  draftHandoffSummary,
  onEndShift,
  onToast,
  activeSleep,
  onStartSleep,
  onEndSleep,
  onLogCompletedSleep,
  onLogActivity,
  onLogMedication,
}: ShiftControlProps) {
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [endShiftVisible, setEndShiftVisible] = useState(false);
  const [intakeVisible, setIntakeVisible] = useState(false);
  const [checkInVisible, setCheckInVisible] = useState(false);
  const [sleepVisible, setSleepVisible] = useState(false);
  const [, forceTick] = useState(0);

  const accent = useThemeColor({}, 'accent');
  const muted = useThemeColor({}, 'muted');
  const danger = useThemeColor({}, 'danger');
  const warning = useThemeColor({}, 'warning');
  const surface = useThemeColor({}, 'surface');

  // Only my own shift has a live timer to tick; someone else's start time is
  // rendered coarsely ("2h ago"), which doesn't need a 30s repaint. The same
  // tick is what brings the long-shift nudge below on screen without a
  // reload — the shift crosses 12h while the app is just sitting there.
  useEffect(() => {
    if (!myShift) return;
    const id = setInterval(() => forceTick((n) => n + 1), 30000);
    return () => clearInterval(id);
  }, [myShift]);

  // Who else is on right now. Informational only — it sits next to the
  // Start Shift button / "On shift" timer rather than replacing either, so
  // an overlapping shift is visible without being a wall. Without this, a
  // forgotten shift is invisible, and the person who forgot is often the one
  // who'd notice it here.
  const othersNote =
    otherActiveShifts.length > 0 ? (
      <View style={styles.othersNote}>
        {otherActiveShifts.map((shift) => (
          <Text key={shift.id} style={[styles.othersNoteText, { color: muted }]}>
            {myShift ? 'Also on shift' : 'On shift'}: {shift.caretaker_name}, started{' '}
            {formatRelativeShort(shift.started_at)}
          </Text>
        ))}
      </View>
    ) : null;

  // What the claimed slot means depends on whether the shift has started.
  // Before: it's the reason the button is there, and it names the hours the
  // caretaker agreed to — so it sits above Start Shift as its label, not as
  // a separate card somewhere else on the screen. After: it's the plan the
  // running shift is being measured against, which is worth one quiet line
  // and nothing more.
  const scheduledNote = scheduledSlot ? (
    <Text style={[styles.scheduledNote, { color: myShift ? muted : accent }]}>
      {myShift ? 'Scheduled' : "You're scheduled"} ·{' '}
      {formatSlotTimeRange(scheduledSlot.startsAt, scheduledSlot.endsAt)}
    </Text>
  ) : null;

  // About my own shift only, and never about anyone else's — the team-wide
  // view stays othersNote's job, which is deliberately neutral about how long
  // someone has been on. This one is self-directed, so it can afford to
  // suggest something.
  const onShiftMs = myShift ? Date.now() - new Date(myShift.started_at).getTime() : 0;
  const longShiftNudge =
    myShift && onShiftMs >= LONG_SHIFT_HOURS * 3600_000 ? (
      <View style={[styles.nudge, { backgroundColor: surface, borderColor: warning }]}>
        <Text style={[styles.nudgeTitle, { color: warning }]}>Still on shift?</Text>
        <Text style={[styles.nudgeText, { color: muted }]}>
          This one has been running {formatDuration(myShift.started_at)}. If you&apos;ve already
          finished, ending it writes the handoff note while you still remember the day.
        </Text>
      </View>
    ) : null;

  // Shown while a shift is running, and — for family — all the time. The two
  // cases write identical rows; the only difference is whether a shift is
  // wrapped around them. Gated on canLogCare too — see its prop comment.
  const showActions = canLogCare && (!!myShift || canLogWithoutShift);

  const actionGrid = (
    /* Five actions, but they aren't five of a kind: four are "record
       that this happened" logs, while Check In records an assessment of
       how the patient is right now. So the four logs keep the tidy 2x2
       of squares and Check In takes the full-width row underneath
       (the `wide` treatment it had before Log Sleep was added). That
       keeps every action visible at a glance — a horizontally scrolling
       strip would hide some of them, and folding activities into the
       Log Intake sheet would bury a distinct kind of event under a
       food/fluid flow. */
    <View style={styles.grid}>
      <ActionTile icon="pills.fill" label="Log Medication" onPress={onLogMedication} />
      <ActionTile icon="drop.fill" label="Log Intake" onPress={() => setIntakeVisible(true)} />
      <ActionTile
        icon="moon.fill"
        label={activeSleep ? 'End Sleep' : 'Log Sleep'}
        onPress={() => setSleepVisible(true)}
      />
      <ActionTile icon="figure.walk" label="Log Activity" onPress={onLogActivity} />
      <ActionTile icon="checkmark.circle.fill" label="Check In" wide onPress={() => setCheckInVisible(true)} />
    </View>
  );

  // Every sheet the tiles open, mounted whenever the tiles are. Kept in one
  // place rather than duplicated across the shift/no-shift branches: the
  // logging behaviour is the same in both, and forking it here is how the
  // two paths would quietly drift apart.
  const actionSheets = showActions ? (
    <>
      <LogIntakeSheet
        visible={intakeVisible}
        itemSuggestions={intakeItemSuggestions}
        onClose={() => setIntakeVisible(false)}
        onConfirm={onLogIntake}
      />
      <CheckInSheet
        visible={checkInVisible}
        flagPresets={flagPresets}
        onClose={() => setCheckInVisible(false)}
        onConfirm={async (status, notes, presets) => {
          // A status check is only written when a status was picked — the
          // sheet also serves as a plain "raise a flag" entry point when only
          // preset chips are tapped.
          let statusCheckId: string | undefined;
          if (status) {
            const statusResult = await onLogStatusCheck(status, notes);
            if (statusResult.error) return { error: statusResult.error };
            statusCheckId = statusResult.id ?? undefined;
          }

          if (presets.length > 0) {
            // Named concerns replace the generic "Flagged via Check In"
            // flag below rather than adding to it: raising both would file
            // two flags for one concern. The notes ride along only when
            // there's no status check to hold them.
            //
            // Severity comes from the preset itself, not from the check-in
            // status: "Fall risk" is as urgent as the primary_caretaker said
            // it is when they defined it, and half of these are raised with
            // no status picked at all (this sheet doubles as the plain
            // raise-a-flag entry point). See
            // 20260810000000_flag_preset_severity.sql.
            for (const preset of presets) {
              const description =
                !status && notes ? `${preset.description} — ${notes}` : preset.description;
              const flagResult = await onRaiseFlag(preset.severity, description, statusCheckId);
              if (flagResult.error) return flagResult;
            }
          } else if (status === 'Concerning' || status === 'Urgent') {
            // A statusless check-in can't reach here, so this stays derived
            // from the status that prompted it.
            const severity: Severity = status === 'Urgent' ? 'high' : 'med';
            const description = notes || `Flagged via Check In: ${status}`;
            const flagResult = await onRaiseFlag(severity, description, statusCheckId);
            if (flagResult.error) return flagResult;
          }

          onToast(
            status ? 'Checked in' : presets.length === 1 ? 'Flag raised' : 'Flags raised'
          );
          return { error: null };
        }}
      />
      <LogSleepSheet
        visible={sleepVisible}
        activeSleep={activeSleep}
        onClose={() => setSleepVisible(false)}
        onStart={async (startIso, notes) => {
          const result = await onStartSleep(startIso, notes);
          if (!result.error) onToast('Sleep started');
          return result;
        }}
        onEnd={async (endIso, notes) => {
          const result = await onEndSleep(endIso, notes);
          if (!result.error) onToast('Sleep ended');
          return result;
        }}
        onLogCompleted={async (startIso, endIso, notes) => {
          const result = await onLogCompletedSleep(startIso, endIso, notes);
          if (!result.error) onToast('Sleep logged');
          return result;
        }}
      />
    </>
  ) : null;

  if (!myShift) {
    return (
      <View style={styles.startWrap}>
        {canStartShift && (
          <>
            {scheduledNote}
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
          </>
        )}
        {othersNote}
        {startError && <Text style={[styles.error, { color: danger }]}>{startError}</Text>}
        {canLogWithoutShift && (
          <>
            {/* Says out loud that nothing is gated behind a shift here, so
                the absence of a Start Shift button reads as the design
                rather than as something missing. */}
            <Text style={[styles.directNote, { color: muted }]}>
              {canStartShift
                ? 'Log anything as it happens — or start the shift above to hand off at the end.'
                : 'Log anything as it happens. No shift needed.'}
            </Text>
            {actionGrid}
          </>
        )}
        {actionSheets}
      </View>
    );
  }

  return (
    <View style={styles.active}>
      <Text style={[styles.timer, { color: muted }]}>
        On shift · {formatDuration(myShift.started_at)}
      </Text>
      {scheduledNote}
      {othersNote}
      {longShiftNudge}

      {actionGrid}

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
      {actionSheets}
    </View>
  );
}

const styles = StyleSheet.create({
  startWrap: {
    gap: 12,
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
  // Sits directly under the timer / Start Shift button, tight against it, so
  // it reads as an annotation on the shift state rather than its own card.
  othersNote: {
    alignItems: 'center',
    gap: 2,
    marginTop: -6,
  },
  othersNoteText: {
    fontSize: 13,
    textAlign: 'center',
  },
  scheduledNote: {
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  directNote: {
    fontSize: 13,
    textAlign: 'center',
  },
  active: {
    gap: 14,
  },
  timer: {
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  // A soft card, not a banner across the top: it's a suggestion about the
  // shift, so it lives with the shift controls and can be read past.
  nudge: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 2,
    marginTop: -4,
  },
  nudgeTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  nudgeText: {
    fontSize: 13,
    lineHeight: 18,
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
