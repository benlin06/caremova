import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { PillSelect } from '@/components/ui/pill-select';
import { ScreenHeader } from '@/components/ui/screen-header';
import { Toast } from '@/components/ui/toast';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useMyCapabilities } from '@/hooks/use-my-capabilities';
import { useThemeColor } from '@/hooks/use-theme-color';
import { useToast } from '@/hooks/use-toast';
import { addDays, formatDayLabel, isSameDay, startOfDay } from '@/lib/calendar';
import {
  fetchCareReport,
  fetchReportableShifts,
  formatReportClock,
  formatReportDate,
  reportIsEmpty,
  reportTotals,
  type CareReport,
  type ReportableShift,
  type ReportKind,
} from '@/lib/care-report';
import {
  PRINT_ACTION_LABEL,
  SHARE_ACTION_LABEL,
  printReport,
  shareReport,
} from '@/lib/export-report';
import { formatDuration } from '@/lib/format-time';
import { usePatientContext } from '@/lib/patient-context';
import { renderReportHtml, reportDocumentTitle, reportFileName } from '@/lib/report-html';
import { useResponsiveLayout } from '@/lib/responsive';
import { getSeverityColor, SEVERITY_LABEL } from '@/lib/severity';

// Turning what's in the app into something that can leave it: a shift or a
// day, laid out as a report and handed to the OS to share, mail or print.
//
// Every care team member can run one, family included, by default — the
// reason this exists is the relative who doesn't use the app and the
// appointment on Thursday, and both of those are usually the family's
// problem to solve. A primary_caretaker can turn this off per role per
// patient (can_export_reports, see
// 20260813000000_patient_role_settings.sql), but only in the UI: nothing
// this screen reads (medication_log, intake_log, issue_flag, handoff_note,
// shift) has a dedicated RLS rule for "reading it to build a report" as
// opposed to reading it for any other screen, so this capability is
// enforced by this screen simply declining to render rather than by the
// database refusing a query.

const PREVIEW_FLAGS = 3;

// Shifts offered without scrolling. A care team a few months old has dozens,
// and an un-capped list pushes the preview — and the export buttons the
// screen exists for — off the bottom of the page.
const SHIFT_PAGE_SIZE = 6;

export function ReportScreen() {
  const insets = useSafeAreaInsets();
  const scheme = useColorScheme() ?? 'light';
  const colors = Colors[scheme];
  const background = useThemeColor({}, 'background');
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const surface = useThemeColor({}, 'surface');
  const accent = useThemeColor({}, 'accent');
  const accentSoft = useThemeColor({}, 'accentSoft');
  const danger = useThemeColor({}, 'danger');

  const { user, patient } = usePatientContext();
  const { contentWidthStyle } = useResponsiveLayout();
  const { message, action, showToast } = useToast();
  const { capabilities, loading: capabilitiesLoading } = useMyCapabilities(patient.id);

  const [kind, setKind] = useState<ReportKind>('shift');
  const [day, setDay] = useState(() => startOfDay(new Date()));
  const [shifts, setShifts] = useState<ReportableShift[]>([]);
  const [shiftsLoading, setShiftsLoading] = useState(true);
  const [selectedShiftId, setSelectedShiftId] = useState<string | null>(null);
  const [shiftsExpanded, setShiftsExpanded] = useState(false);
  const [report, setReport] = useState<CareReport | null>(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<'share' | 'print' | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Guards against an in-flight request landing after a newer one — needed
  // now that these run from three places (mount, tab focus, pull-to-refresh)
  // instead of just the one effect they used to live in.
  const shiftsRequestId = useRef(0);
  const refetchShifts = useCallback(async () => {
    const requestId = ++shiftsRequestId.current;
    setShiftsLoading(true);
    const result = await fetchReportableShifts(patient.id);
    if (requestId !== shiftsRequestId.current) return;
    setShifts(result.shifts);
    // The newest shift is what someone opening this screen almost always
    // wants — the one they just finished, or the one they're on.
    setSelectedShiftId((prev) => prev ?? result.shifts[0]?.id ?? null);
    if (result.error) setError(result.error);
    setShiftsLoading(false);
  }, [patient.id]);

  useEffect(() => {
    refetchShifts();
  }, [refetchShifts]);

  const target = useMemo(() => {
    if (kind === 'shift') {
      return selectedShiftId ? ({ kind: 'shift', shiftId: selectedShiftId } as const) : null;
    }
    return { kind: 'day', dayIso: day.toISOString() } as const;
  }, [kind, selectedShiftId, day]);

  const reportRequestId = useRef(0);
  const refetchReport = useCallback(async () => {
    if (!target) {
      setReport(null);
      return;
    }
    const requestId = ++reportRequestId.current;
    setReportLoading(true);
    const result = await fetchCareReport(patient, target, user.name || 'A care team member');
    if (requestId !== reportRequestId.current) return;
    setReport(result.report);
    setError(result.error);
    setReportLoading(false);
  }, [patient, target, user.name]);

  useEffect(() => {
    refetchReport();
  }, [refetchReport]);

  // The Reports tab stays mounted when navigating away, so without this a
  // shift ended (or anything else logged) on the Shift tab a moment ago
  // would still show its pre-change state — "in progress", missing the
  // last few entries — right after switching back here.
  useFocusEffect(
    useCallback(() => {
      refetchShifts();
      refetchReport();
    }, [refetchShifts, refetchReport])
  );

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([refetchShifts(), refetchReport()]);
    setRefreshing(false);
  }, [refetchShifts, refetchReport]);

  const totals = report ? reportTotals(report) : null;

  const handleExport = useCallback(
    async (mode: 'share' | 'print') => {
      if (!report || exporting) return;
      setExporting(mode);
      const html = renderReportHtml(report);
      const title = reportDocumentTitle(report);
      const result =
        mode === 'share'
          ? await shareReport({ html, fileName: reportFileName(report, 'pdf'), title })
          : await printReport({ html, title });
      setExporting(null);
      if (result.error) showToast(result.error);
      else if (result.message) showToast(result.message);
    },
    [report, exporting, showToast]
  );

  const sectionCounts = report
    ? [
        { label: 'Medications', count: report.medications.length },
        { label: 'Food & fluid', count: report.intake.length },
        { label: 'Sleep', count: report.sleep.length },
        { label: 'Activities', count: report.activities.length },
        { label: 'Check-ins', count: report.checkIns.length },
        { label: 'Flags', count: report.flags.length },
        { label: 'Handoff notes', count: report.handoffNotes.length },
      ]
    : [];

  if (capabilitiesLoading) {
    return (
      <View style={[styles.screen, styles.centered, { backgroundColor: background, paddingTop: insets.top }]}>
        <ActivityIndicator />
      </View>
    );
  }

  if (!capabilities.canExportReports) {
    return (
      <View style={[styles.screen, { backgroundColor: background, paddingTop: insets.top }]}>
        <ScreenHeader title="Reports" />
        <View style={[styles.content, contentWidthStyle, styles.centered]}>
          <Text style={[styles.emptyText, { color: muted }]}>
            You don&apos;t have access to reports for {patient.name}.
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: background, paddingTop: insets.top }]}>
      <ScreenHeader title="Reports" />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          contentWidthStyle,
          { paddingBottom: insets.bottom + 32 },
        ]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={accent} />
        }>
        <Text style={[styles.intro, { color: muted }]}>
          A printable summary of {patient.name}&apos;s care — one shift, or a whole day — to send to
          family who don&apos;t use the app or take to an appointment.
        </Text>

        <PillSelect
          options={[
            { value: 'shift', label: 'One shift' },
            { value: 'day', label: 'One day' },
          ]}
          value={kind}
          onChange={(value) => value && setKind(value as ReportKind)}
        />

        {kind === 'shift' ? (
          shiftsLoading ? (
            <ActivityIndicator style={styles.loading} />
          ) : shifts.length === 0 ? (
            <Text style={[styles.emptyText, { color: muted }]}>
              No shifts have been run for {patient.name} yet. A day report covers everything logged
              without a shift.
            </Text>
          ) : (
            <View style={[styles.card, { backgroundColor: surface, borderColor: border }]}>
              {(shiftsExpanded ? shifts : shifts.slice(0, SHIFT_PAGE_SIZE)).map((shift, i) => {
                const selected = shift.id === selectedShiftId;
                return (
                  <Pressable
                    key={shift.id}
                    onPress={() => setSelectedShiftId(shift.id)}
                    accessibilityLabel={`Report for ${shift.caretakerName}'s shift on ${formatDayLabel(
                      new Date(shift.startedAt)
                    )}`}
                    style={({ pressed }) => [
                      styles.shiftRow,
                      i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: border },
                      selected && { backgroundColor: accentSoft },
                      pressed && styles.dim,
                    ]}>
                    <View style={styles.shiftRowLeft}>
                      <Text style={[styles.rowTitle, { color: text }]}>
                        {formatDayLabel(new Date(shift.startedAt))} ·{' '}
                        {formatReportClock(shift.startedAt)} –{' '}
                        {shift.endedAt ? formatReportClock(shift.endedAt) : 'ongoing'}
                      </Text>
                      <Text style={[styles.rowMeta, { color: muted }]}>
                        {shift.caretakerName} ·{' '}
                        {formatDuration(
                          shift.startedAt,
                          shift.endedAt ? new Date(shift.endedAt) : new Date()
                        )}
                        {shift.endedAt ? '' : ' so far'}
                      </Text>
                    </View>
                    {selected && <IconSymbol name="checkmark" size={18} color={accent} />}
                  </Pressable>
                );
              })}
              {!shiftsExpanded && shifts.length > SHIFT_PAGE_SIZE && (
                <Pressable
                  onPress={() => setShiftsExpanded(true)}
                  style={({ pressed }) => [
                    styles.shiftRow,
                    styles.moreRow,
                    { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: border },
                    pressed && styles.dim,
                  ]}>
                  <Text style={[styles.rowTitle, { color: accent }]}>
                    Earlier shifts ({shifts.length - SHIFT_PAGE_SIZE} more)
                  </Text>
                </Pressable>
              )}
            </View>
          )
        ) : (
          <View style={[styles.dayBar, { borderColor: border, backgroundColor: surface }]}>
            <Pressable
              onPress={() => setDay((prev) => addDays(prev, -1))}
              hitSlop={8}
              accessibilityLabel="Previous day"
              style={({ pressed }) => [styles.dayArrow, pressed && styles.dim]}>
              <IconSymbol name="chevron.left" size={20} color={accent} />
            </Pressable>
            <Pressable
              onPress={() => setDay(startOfDay(new Date()))}
              hitSlop={8}
              style={({ pressed }) => [styles.dayLabelWrap, pressed && styles.dim]}>
              <Text style={[styles.dayLabel, { color: text }]}>
                {formatReportDate(day.toISOString())}
              </Text>
              <Text style={[styles.dayLabelHint, { color: muted }]}>Tap for today</Text>
            </Pressable>
            <Pressable
              // A report for tomorrow would be empty by definition, so the
              // forward arrow stops at today rather than walking into it.
              onPress={() => setDay((prev) => (isSameDay(prev, startOfDay(new Date())) ? prev : addDays(prev, 1)))}
              hitSlop={8}
              disabled={isSameDay(day, startOfDay(new Date()))}
              accessibilityLabel="Next day"
              style={({ pressed }) => [
                styles.dayArrow,
                (pressed || isSameDay(day, startOfDay(new Date()))) && styles.dim,
              ]}>
              <IconSymbol name="chevron.right" size={20} color={accent} />
            </Pressable>
          </View>
        )}

        {error && <Text style={[styles.errorText, { color: danger }]}>{error}</Text>}

        {reportLoading ? (
          <ActivityIndicator style={styles.loading} />
        ) : report && totals ? (
          <View style={styles.preview}>
            <View style={[styles.card, styles.previewCard, { backgroundColor: surface, borderColor: border }]}>
              <Text style={[styles.previewEyebrow, { color: accent }]}>{report.title}</Text>
              <Text style={[styles.previewTitle, { color: text }]}>{report.patient.name}</Text>
              <Text style={[styles.previewPeriod, { color: muted }]}>{report.periodLabel}</Text>
              {report.coverage.length > 0 && (
                <Text style={[styles.previewPeriod, { color: muted }]}>
                  Covered by{' '}
                  {report.coverage
                    .map(
                      (shift) =>
                        `${shift.caretaker} (${formatReportClock(shift.startedAt)}–${
                          shift.endedAt ? formatReportClock(shift.endedAt) : 'ongoing'
                        })`
                    )
                    .join(', ')}
                </Text>
              )}

              <View style={styles.tiles}>
                {[
                  { label: 'Meds given', value: String(totals.given) },
                  { label: 'Not given', value: String(totals.missed) },
                  { label: 'Food & fluid', value: String(totals.intake) },
                  { label: 'Sleep', value: totals.sleepLabel },
                  { label: 'Activities', value: String(totals.activities) },
                  { label: 'Flags', value: String(totals.flags) },
                ].map((tile) => (
                  <View key={tile.label} style={[styles.tile, { borderColor: border }]}>
                    <Text style={[styles.tileValue, { color: text }]}>{tile.value}</Text>
                    <Text style={[styles.tileLabel, { color: muted }]}>{tile.label}</Text>
                  </View>
                ))}
              </View>

              {reportIsEmpty(report) ? (
                <Text style={[styles.emptyText, { color: muted }]}>
                  Nothing was logged during this {report.kind === 'shift' ? 'shift' : 'day'}. The
                  report will say so.
                </Text>
              ) : (
                <>
                  {report.flags.slice(0, PREVIEW_FLAGS).map((flag, i) => (
                    <View key={`${flag.at}-${i}`} style={styles.flagRow}>
                      <View
                        style={[
                          styles.severityDot,
                          { backgroundColor: getSeverityColor(colors, flag.severity) },
                        ]}
                      />
                      <Text style={[styles.flagText, { color: text }]} numberOfLines={2}>
                        {SEVERITY_LABEL[flag.severity]} · {flag.description}
                      </Text>
                    </View>
                  ))}
                  <View style={styles.sectionCounts}>
                    {sectionCounts
                      .filter((entry) => entry.count > 0)
                      .map((entry) => (
                        <Text key={entry.label} style={[styles.sectionCount, { color: muted }]}>
                          {entry.label}: {entry.count}
                        </Text>
                      ))}
                  </View>
                </>
              )}
            </View>

            <View style={styles.actions}>
              <Pressable
                onPress={() => handleExport('share')}
                disabled={!!exporting}
                style={({ pressed }) => [
                  styles.primaryButton,
                  { backgroundColor: accent },
                  (pressed || !!exporting) && styles.dim,
                ]}>
                <Text style={styles.primaryButtonText}>
                  {exporting === 'share' ? 'Preparing…' : SHARE_ACTION_LABEL}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => handleExport('print')}
                disabled={!!exporting}
                style={({ pressed }) => [
                  styles.secondaryButton,
                  { borderColor: border },
                  (pressed || !!exporting) && styles.dim,
                ]}>
                <Text style={[styles.secondaryButtonText, { color: text }]}>
                  {exporting === 'print' ? 'Preparing…' : PRINT_ACTION_LABEL}
                </Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </ScrollView>
      <Toast message={message} action={action} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 4,
    gap: 16,
  },
  intro: {
    fontSize: 14,
    lineHeight: 20,
  },
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    overflow: 'hidden',
  },
  shiftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  shiftRowLeft: {
    flexShrink: 1,
    gap: 1,
  },
  moreRow: {
    justifyContent: 'center',
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  rowMeta: {
    fontSize: 13,
  },
  dayBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    paddingVertical: 8,
    paddingHorizontal: 8,
  },
  dayArrow: {
    width: 40,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayLabelWrap: {
    flexShrink: 1,
    alignItems: 'center',
  },
  dayLabel: {
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
  },
  dayLabelHint: {
    fontSize: 11,
  },
  loading: {
    marginTop: 16,
  },
  errorText: {
    fontSize: 14,
  },
  emptyText: {
    fontSize: 14,
    lineHeight: 20,
  },
  preview: {
    gap: 16,
  },
  previewCard: {
    padding: 16,
    gap: 4,
  },
  previewEyebrow: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  previewTitle: {
    fontSize: 20,
    fontWeight: '700',
  },
  previewPeriod: {
    fontSize: 13,
  },
  tiles: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  tile: {
    flexGrow: 1,
    minWidth: 88,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
    gap: 2,
  },
  tileValue: {
    fontSize: 17,
    fontWeight: '700',
  },
  tileLabel: {
    fontSize: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  flagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
  },
  severityDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  flagText: {
    flexShrink: 1,
    fontSize: 13,
  },
  sectionCounts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 14,
    rowGap: 2,
    marginTop: 12,
  },
  sectionCount: {
    fontSize: 12,
  },
  actions: {
    gap: 10,
  },
  primaryButton: {
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  primaryButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  secondaryButton: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 14,
    alignItems: 'center',
  },
  secondaryButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  dim: {
    opacity: 0.6,
  },
});
