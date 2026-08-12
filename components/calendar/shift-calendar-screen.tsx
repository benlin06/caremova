import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScheduleShiftSheet } from '@/components/calendar/schedule-shift-sheet';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { PillSelect } from '@/components/ui/pill-select';
import { Toast } from '@/components/ui/toast';
import { useMyRole } from '@/hooks/use-my-role';
import { useScheduledShifts, type ScheduledShift } from '@/hooks/use-scheduled-shifts';
import { useThemeColor } from '@/hooks/use-theme-color';
import { useToast } from '@/hooks/use-toast';
import {
  CALENDAR_VIEW_LABEL,
  CALENDAR_VIEW_MODES,
  DAYS_IN_WEEK,
  formatDayHeading,
  formatDayLabel,
  formatRangeLabel,
  formatSlotDayTime,
  formatSlotLength,
  formatSlotTimeRange,
  isSameDay,
  isSameMonth,
  monthGridDays,
  startOfDay,
  stepAnchor,
  visibleRange,
  weekDays,
  weekdayInitials,
  type CalendarViewMode,
} from '@/lib/calendar';
import { usePatientContext } from '@/lib/patient-context';
import { findClaimConflicts, type ConflictSlot } from '@/lib/scheduled-shift-conflicts';
import { useResponsiveLayout } from '@/lib/responsive';

// Posting a slot is deciding what the rota looks like, which stays with the
// two roles that run it (scheduled_shift_insert_carers, unchanged in
// 20260810020000_scheduled_shift.sql).
//
// Claiming is a separate question and no longer shares this gate: taking an
// open slot is how a family member gets the shift flow for those hours
// (has_claimed_slot_now — see 20260811020000_direct_and_shift_logging.sql),
// so gating the Claim button on role would lock the door this feature exists
// to open. Any active member may take an open slot or drop their own; nobody
// but the primary_caretaker may take one off somebody else, which is the rule
// that was ever doing real work here.
function canSchedule(role: string | null) {
  return role === 'primary_caretaker' || role === 'caretaker';
}

// What tapping the date label in the middle of the navigation bar does, said
// in the units of the view that's showing.
const JUMP_HINT: Record<CalendarViewMode, string> = {
  day: 'Tap for today',
  week: 'Tap for this week',
  month: 'Tap for this month',
};

// Slots drawn as dots in a month cell before the rest become "+N". Three is
// what fits beside a date in a cell this size without the dots wrapping.
const MONTH_CELL_DOTS = 3;

function SlotRow({
  slot,
  isMine,
  canAct,
  canDelete,
  onToggleClaim,
  onDelete,
}: {
  slot: ScheduledShift;
  isMine: boolean;
  canAct: boolean;
  canDelete: boolean;
  onToggleClaim: () => void;
  onDelete: () => void;
}) {
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const surface = useThemeColor({}, 'surface');
  const accent = useThemeColor({}, 'accent');
  const accentSoft = useThemeColor({}, 'accentSoft');
  const warning = useThemeColor({}, 'warning');

  const open = !slot.caretakerId;
  // An open slot is the one thing on this screen that needs someone to do
  // something about it, so it's the only one that gets a colored edge.
  const stripeColor = open ? warning : isMine ? accent : border;

  return (
    <View
      style={[
        styles.slot,
        { backgroundColor: isMine ? accentSoft : surface, borderColor: border },
      ]}>
      <View style={[styles.slotStripe, { backgroundColor: stripeColor }]} />
      <View style={styles.slotBody}>
        <Text style={[styles.slotTime, { color: text }]}>
          {formatSlotTimeRange(slot.startsAt, slot.endsAt)}
        </Text>
        <Text style={[styles.slotWho, { color: open ? warning : muted }]}>
          {open ? 'Open — needs cover' : isMine ? 'You' : slot.caretakerName}
          {' · '}
          {formatSlotLength(slot.startsAt, slot.endsAt)}
        </Text>
        {slot.note && (
          <Text style={[styles.slotNote, { color: muted }]} numberOfLines={2}>
            {slot.note}
          </Text>
        )}
      </View>
      <View style={styles.slotActions}>
        {canAct && (open || isMine) && (
          <Pressable
            onPress={onToggleClaim}
            hitSlop={6}
            style={({ pressed }) => [
              styles.claimButton,
              open
                ? { backgroundColor: accent }
                : { borderWidth: StyleSheet.hairlineWidth, borderColor: border },
              pressed && styles.dim,
            ]}>
            <Text style={[styles.claimButtonText, { color: open ? '#fff' : muted }]}>
              {open ? 'Claim' : 'Release'}
            </Text>
          </Pressable>
        )}
        {canDelete && (
          <Pressable onPress={onDelete} hitSlop={8} style={({ pressed }) => pressed && styles.dim}>
            <IconSymbol name="xmark" size={16} color={muted} />
          </Pressable>
        )}
      </View>
    </View>
  );
}

export function ShiftCalendarScreen() {
  const insets = useSafeAreaInsets();
  const background = useThemeColor({}, 'background');
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const surface = useThemeColor({}, 'surface');
  const accent = useThemeColor({}, 'accent');
  const accentSoft = useThemeColor({}, 'accentSoft');
  const warning = useThemeColor({}, 'warning');
  const danger = useThemeColor({}, 'danger');

  const { user, patient } = usePatientContext();
  const { role: myRole } = useMyRole(patient.id);
  const { isTwoColumn, splitContentWidthStyle } = useResponsiveLayout();
  const { message, action, showToast } = useToast();

  // Which day is on screen, and in what shape. The anchor is a day rather
  // than an index so "today" is a single assignment, and it's shared by all
  // three views: switching Week → Day keeps you on the day you were already
  // looking at instead of snapping back to today, and picking a day in the
  // month grid is what Day view then opens on.
  const [mode, setMode] = useState<CalendarViewMode>('week');
  const [anchor, setAnchor] = useState(() => startOfDay(new Date()));
  const [sheetDay, setSheetDay] = useState<Date | null>(null);
  const [deleting, setDeleting] = useState<ScheduledShift | null>(null);
  // A claim held up by an overlap with something this caretaker already
  // agreed to cover. Held rather than cancelled — the warning exists to be
  // acknowledged, not to overrule them (see lib/scheduled-shift-conflicts).
  const [claimConflict, setClaimConflict] = useState<{
    slot: ScheduledShift;
    clashes: ConflictSlot[];
  } | null>(null);

  const days = useMemo(() => weekDays(anchor), [anchor]);
  const gridDays = useMemo(() => monthGridDays(anchor), [anchor]);
  const weekdays = useMemo(() => weekdayInitials(), []);
  // One fetch window per view. The month case covers the whole grid, leading
  // and trailing days included, so the days bleeding in from the neighbouring
  // months aren't drawn empty when they aren't.
  const range = useMemo(() => visibleRange(mode, anchor), [mode, anchor]);
  const rangeStartIso = range.start.toISOString();
  const rangeEndIso = range.end.toISOString();

  const { shifts, loading, error, refetch, addShift, setClaim, deleteShift } = useScheduledShifts(
    patient.id,
    user.id,
    rangeStartIso,
    rangeEndIso
  );

  // Tabs stay mounted, so a slot claimed from another device (or the Shift
  // tab's team changing) would otherwise sit stale until a reload.
  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch])
  );

  const schedulable = canSchedule(myRole);
  // See canSchedule's note: claiming is open to the whole team, posting isn't.
  const claimable = myRole !== null;
  const isPrimary = myRole === 'primary_caretaker';
  const today = startOfDay(new Date());

  // A slot lands on the day it starts. An overnight shift shows once, under
  // the evening it began — formatSlotTimeRange spells out the next-day end.
  const slotsByDay = useMemo(() => {
    const map = new Map<string, ScheduledShift[]>();
    for (const slot of shifts) {
      const key = startOfDay(new Date(slot.startsAt)).toDateString();
      const existing = map.get(key);
      if (existing) existing.push(slot);
      else map.set(key, [slot]);
    }
    return map;
  }, [shifts]);

  const openCount = shifts.filter((slot) => !slot.caretakerId).length;

  const applyClaim = async (slot: ScheduledShift, claiming: boolean) => {
    const { error: actionError } = await setClaim(slot.id, claiming);
    if (actionError) {
      showToast(actionError);
      return;
    }
    showToast(claiming ? 'Shift claimed' : 'Shift released');
  };

  const handleToggleClaim = async (slot: ScheduledShift) => {
    const claiming = !slot.caretakerId;
    // Releasing can't clash with anything, so only the claim direction pays
    // for the check.
    if (claiming) {
      const clashes = await findClaimConflicts(user.id, slot);
      if (clashes.length > 0) {
        setClaimConflict({ slot, clashes });
        return;
      }
    }
    await applyClaim(slot, claiming);
  };

  // One slot row, wired identically wherever it's drawn — the day list, a
  // week column, or the day picked out of the month grid. Claiming, releasing
  // and removing behave the same in all three views because all three end up
  // here.
  const renderSlot = (slot: ScheduledShift) => (
    <SlotRow
      key={slot.id}
      slot={slot}
      isMine={slot.caretakerId === user.id}
      canAct={claimable}
      canDelete={isPrimary || slot.createdBy === user.id}
      onToggleClaim={() => handleToggleClaim(slot)}
      onDelete={() => setDeleting(slot)}
    />
  );

  // A day's worth of the calendar: its heading, its add affordance, and its
  // slots. `heading` is dropped in Day view, where the navigation bar
  // directly above is already showing the date.
  const renderDay = (day: Date, { heading = true }: { heading?: boolean } = {}) => {
    const daySlots = slotsByDay.get(day.toDateString()) ?? [];
    const isToday = isSameDay(day, today);
    return (
      <>
        {heading && (
          <View style={styles.dayHeader}>
            <Text
              style={[
                styles.dayHeading,
                { color: isToday ? accent : text },
                isToday && styles.dayHeadingToday,
              ]}>
              {formatDayHeading(day)}
              {isToday ? ' · Today' : ''}
            </Text>
            {schedulable && (
              <Pressable
                onPress={() => setSheetDay(day)}
                hitSlop={8}
                accessibilityLabel={`Add a shift on ${formatDayHeading(day)}`}
                style={({ pressed }) => pressed && styles.dim}>
                <Text style={[styles.dayAdd, { color: accent }]}>+</Text>
              </Pressable>
            )}
          </View>
        )}
        {daySlots.length === 0 ? (
          <Text style={[styles.dayEmpty, { color: muted }]}>Nothing scheduled</Text>
        ) : (
          daySlots.map(renderSlot)
        )}
      </>
    );
  };

  return (
    <View style={[styles.screen, { backgroundColor: background, paddingTop: insets.top }]}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          splitContentWidthStyle,
          { paddingBottom: insets.bottom + 32 },
        ]}>
        <View style={styles.header}>
          <View>
            <Text style={[styles.title, { color: text }]}>Shift Calendar</Text>
            <Text style={[styles.subtitle, { color: muted }]}>
              {patient.name}
              {openCount > 0 ? ` · ${openCount} open slot${openCount === 1 ? '' : 's'}` : ''}
            </Text>
          </View>
          {schedulable && (
            <Pressable
              onPress={() => setSheetDay(mode === 'week' ? today : anchor)}
              hitSlop={8}
              style={({ pressed }) => [
                styles.addButton,
                { backgroundColor: accent },
                pressed && styles.dim,
              ]}>
              <Text style={styles.addButtonText}>+ Shift</Text>
            </Pressable>
          )}
        </View>

        {/* Day / Week / Month. The same slots, the same actions on them —
            only how much of the calendar is on screen at once changes. */}
        <PillSelect
          options={CALENDAR_VIEW_MODES.map((value) => ({
            value,
            label: CALENDAR_VIEW_LABEL[value],
          }))}
          value={mode}
          onChange={(value) => value && setMode(value)}
        />

        <View style={[styles.weekBar, { borderColor: border, backgroundColor: surface }]}>
          <Pressable
            onPress={() => setAnchor((prev) => stepAnchor(mode, prev, -1))}
            hitSlop={8}
            accessibilityLabel={`Previous ${mode}`}
            style={({ pressed }) => [styles.weekArrow, pressed && styles.dim]}>
            <IconSymbol name="chevron.left" size={20} color={accent} />
          </Pressable>
          <Pressable
            onPress={() => setAnchor(startOfDay(new Date()))}
            hitSlop={8}
            style={({ pressed }) => [styles.weekLabelWrap, pressed && styles.dim]}>
            <Text style={[styles.weekLabel, { color: text }]}>
              {formatRangeLabel(mode, anchor)}
            </Text>
            <Text style={[styles.weekLabelHint, { color: muted }]}>{JUMP_HINT[mode]}</Text>
          </Pressable>
          <Pressable
            onPress={() => setAnchor((prev) => stepAnchor(mode, prev, 1))}
            hitSlop={8}
            accessibilityLabel={`Next ${mode}`}
            style={({ pressed }) => [styles.weekArrow, pressed && styles.dim]}>
            <IconSymbol name="chevron.right" size={20} color={accent} />
          </Pressable>
        </View>

        {loading ? (
          <ActivityIndicator style={styles.loading} />
        ) : error ? (
          <Text style={[styles.errorText, { color: danger }]}>{error}</Text>
        ) : mode === 'day' ? (
          <View style={styles.day}>{renderDay(anchor, { heading: false })}</View>
        ) : mode === 'week' ? (
          // On a desktop-width window the seven day cards sit two-up: a
          // single column of mostly-empty days is a lot of scrolling for a
          // week that fits on one screen.
          <View style={[styles.week, isTwoColumn && styles.weekGrid]}>
            {days.map((day) => (
              <View key={day.toISOString()} style={[styles.day, isTwoColumn && styles.dayGridItem]}>
                {renderDay(day)}
              </View>
            ))}
          </View>
        ) : (
          // Month: the grid answers "where are the gaps" at a glance — one
          // dot per slot, colored the way the week view colors its rows — and
          // the day you tap opens underneath it with the real, actionable
          // rows. Nothing is claimable from a 40px cell, and pretending
          // otherwise would be the one place the three views disagreed.
          <View style={styles.month}>
            <View style={styles.monthWeekdays}>
              {weekdays.map((label, i) => (
                <Text key={i} style={[styles.monthWeekday, { color: muted }]}>
                  {label}
                </Text>
              ))}
            </View>
            <View style={styles.monthGrid}>
              {gridDays.map((day) => {
                const daySlots = slotsByDay.get(day.toDateString()) ?? [];
                const isToday = isSameDay(day, today);
                const isSelected = isSameDay(day, anchor);
                const outside = !isSameMonth(day, anchor);
                return (
                  <Pressable
                    key={day.toISOString()}
                    onPress={() => setAnchor(startOfDay(day))}
                    accessibilityLabel={`${formatDayLabel(day)}, ${daySlots.length} shift${
                      daySlots.length === 1 ? '' : 's'
                    }`}
                    style={({ pressed }) => [
                      styles.monthCell,
                      { borderColor: isSelected ? accent : 'transparent' },
                      isSelected && { backgroundColor: accentSoft },
                      pressed && styles.dim,
                    ]}>
                    <Text
                      style={[
                        styles.monthCellNumber,
                        { color: isToday ? accent : outside ? muted : text },
                        (isToday || isSelected) && styles.monthCellNumberStrong,
                        outside && styles.monthCellOutside,
                      ]}>
                      {day.getDate()}
                    </Text>
                    <View style={styles.monthCellDots}>
                      {daySlots.slice(0, MONTH_CELL_DOTS).map((slot) => (
                        <View
                          key={slot.id}
                          style={[
                            styles.monthDot,
                            {
                              backgroundColor: !slot.caretakerId
                                ? warning
                                : slot.caretakerId === user.id
                                  ? accent
                                  : border,
                            },
                          ]}
                        />
                      ))}
                      {daySlots.length > MONTH_CELL_DOTS && (
                        <Text style={[styles.monthDotOverflow, { color: muted }]}>
                          +{daySlots.length - MONTH_CELL_DOTS}
                        </Text>
                      )}
                    </View>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.day}>
              <Text style={[styles.monthSelectedHeading, { color: text }]}>
                {formatDayLabel(anchor)}
                {isSameDay(anchor, today) ? ' · Today' : ''}
              </Text>
              {renderDay(anchor, { heading: false })}
            </View>
          </View>
        )}

        {!schedulable && (
          <Text style={[styles.readOnlyNote, { color: muted }]}>
            Caretakers post the shifts here. Claim one and you can run it like a shift — start it,
            log against it, and hand off at the end.
          </Text>
        )}
      </ScrollView>

      <ScheduleShiftSheet
        visible={!!sheetDay}
        defaultDay={sheetDay ?? today}
        onClose={() => setSheetDay(null)}
        onSchedule={async (shift) => {
          const result = await addShift(shift);
          if (!result.error) showToast(shift.claim ? 'Shift scheduled' : 'Open slot posted');
          return result;
        }}
      />
      <ConfirmDialog
        visible={!!claimConflict}
        title="You're already booked then"
        message={
          claimConflict
            ? `This overlaps ${claimConflict.clashes
                .map(
                  (clash) =>
                    `${formatSlotDayTime(clash.startsAt)} ${formatSlotTimeRange(
                      clash.startsAt,
                      clash.endsAt
                    )}${clash.patientName ? ` for ${clash.patientName}` : ''}`
                )
                .join(', ')}. Claim it anyway?`
            : ''
        }
        confirmLabel="Claim Anyway"
        onCancel={() => setClaimConflict(null)}
        onConfirm={async () => {
          if (!claimConflict) return;
          const slot = claimConflict.slot;
          setClaimConflict(null);
          await applyClaim(slot, true);
        }}
      />
      <ConfirmDialog
        visible={!!deleting}
        title="Remove this slot?"
        message={
          deleting
            ? `${formatSlotTimeRange(deleting.startsAt, deleting.endsAt)} will come off the calendar.`
            : ''
        }
        confirmLabel="Remove"
        destructive
        onCancel={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          const slot = deleting;
          setDeleting(null);
          const { error: deleteError } = await deleteShift(slot.id);
          showToast(deleteError ?? 'Slot removed');
        }}
      />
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
    gap: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 14,
  },
  addButton: {
    borderRadius: 20,
    paddingVertical: 9,
    paddingHorizontal: 16,
  },
  addButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
  weekBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    paddingVertical: 8,
    paddingHorizontal: 8,
  },
  weekArrow: {
    width: 40,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekLabelWrap: {
    flexShrink: 1,
    alignItems: 'center',
  },
  weekLabel: {
    fontSize: 16,
    fontWeight: '700',
  },
  weekLabelHint: {
    fontSize: 11,
  },
  loading: {
    marginTop: 24,
  },
  errorText: {
    fontSize: 14,
  },
  week: {
    gap: 18,
  },
  weekGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 20,
  },
  day: {
    gap: 8,
  },
  dayGridItem: {
    // Two per row, accounting for the 20px column gap.
    width: '47%',
    flexGrow: 1,
  },
  month: {
    gap: 16,
  },
  monthWeekdays: {
    flexDirection: 'row',
  },
  monthWeekday: {
    // Same seventh-of-the-width as a grid cell, so the initials line up over
    // the columns they label.
    width: `${100 / DAYS_IN_WEEK}%`,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  monthGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 2,
  },
  monthCell: {
    width: `${100 / DAYS_IN_WEEK}%`,
    minHeight: 52,
    alignItems: 'center',
    paddingTop: 4,
    paddingBottom: 6,
    gap: 4,
    borderWidth: 1,
    borderRadius: 10,
  },
  monthCellNumber: {
    fontSize: 14,
  },
  monthCellNumberStrong: {
    fontWeight: '700',
  },
  monthCellOutside: {
    opacity: 0.6,
  },
  monthCellDots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    minHeight: 6,
  },
  monthDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  monthDotOverflow: {
    fontSize: 10,
    fontWeight: '600',
  },
  monthSelectedHeading: {
    fontSize: 15,
    fontWeight: '700',
  },
  dayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dayHeading: {
    fontSize: 14,
    fontWeight: '600',
  },
  dayHeadingToday: {
    fontWeight: '700',
  },
  dayAdd: {
    fontSize: 20,
    fontWeight: '700',
    lineHeight: 22,
  },
  dayEmpty: {
    fontSize: 13,
    paddingVertical: 2,
  },
  slot: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    overflow: 'hidden',
    paddingRight: 12,
    gap: 10,
  },
  slotStripe: {
    width: 4,
    alignSelf: 'stretch',
  },
  slotBody: {
    flex: 1,
    paddingVertical: 10,
    gap: 1,
  },
  slotTime: {
    fontSize: 15,
    fontWeight: '600',
  },
  slotWho: {
    fontSize: 13,
  },
  slotNote: {
    fontSize: 13,
    marginTop: 2,
  },
  slotActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  claimButton: {
    borderRadius: 14,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  claimButtonText: {
    fontSize: 13,
    fontWeight: '700',
  },
  readOnlyNote: {
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
  },
  dim: {
    opacity: 0.6,
  },
});
