import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { PillSelect } from '@/components/ui/pill-select';
import { ScreenHeader } from '@/components/ui/screen-header';
import { useRecordEdits } from '@/hooks/use-record-edits';
import { useThemeColor } from '@/hooks/use-theme-color';
import { formatAbsolute, formatRelativeShort } from '@/lib/format-time';
import { usePatientContext } from '@/lib/patient-context';
import {
  describeChange,
  editTitle,
  entityIcon,
  type RecordEdit,
} from '@/lib/record-edit';
import { useResponsiveLayout } from '@/lib/responsive';

// Everything that was changed after it was first written: a dose's status
// corrected, a shift's end time fixed, a phone number updated, a log entry
// deleted. One screen, in time order, with who did it.
//
// Read-only for everyone on the care team, family included (record_edit's
// only policy is a select for active members). Being able to see that the
// record hasn't quietly changed under you is the entire point, and that's
// worth least to the people who can edit it.

const PAGE_SIZE = 25;

type Filter = 'all' | 'update' | 'delete';

const FILTER_LABEL: Record<Filter, string> = {
  all: 'Everything',
  update: 'Corrections',
  delete: 'Deletions',
};

function EditCard({ edit, names }: { edit: RecordEdit; names: Map<string, string> }) {
  const surface = useThemeColor({}, 'surface');
  const border = useThemeColor({}, 'border');
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const accent = useThemeColor({}, 'accent');
  const accentSoft = useThemeColor({}, 'accentSoft');
  const danger = useThemeColor({}, 'danger');
  const dangerSoft = useThemeColor({}, 'dangerSoft');

  const deleted = edit.action === 'delete';
  const tint = deleted ? danger : accent;

  return (
    <View style={[styles.card, { backgroundColor: surface, borderColor: border }]}>
      <View style={[styles.iconWrap, { backgroundColor: deleted ? dangerSoft : accentSoft }]}>
        <IconSymbol name={entityIcon(edit.entity)} size={18} color={tint} />
      </View>
      <View style={styles.cardBody}>
        <Text style={[styles.cardTitle, { color: text }]}>
          {editTitle(edit)}
          {deleted ? ' · Deleted' : ''}
        </Text>
        {edit.changes.map((change, i) => (
          <Text key={`${change.field}-${i}`} style={[styles.change, { color: muted }]}>
            {describeChange(edit, change, names)}
          </Text>
        ))}
        <Text style={[styles.cardMeta, { color: muted }]}>
          {edit.editorName} · {formatRelativeShort(edit.editedAt)} · {formatAbsolute(edit.editedAt)}
        </Text>
      </View>
    </View>
  );
}

export function AuditTrailScreen() {
  const insets = useSafeAreaInsets();
  const background = useThemeColor({}, 'background');
  const muted = useThemeColor({}, 'muted');
  const accent = useThemeColor({}, 'accent');
  const danger = useThemeColor({}, 'danger');

  const { patient } = usePatientContext();
  const { contentWidthStyle } = useResponsiveLayout();
  const { edits, names, loading, error, refetch } = useRecordEdits(patient.id);
  const [filter, setFilter] = useState<Filter>('all');
  const [expanded, setExpanded] = useState(false);

  // Corrections land here from every other tab, and this screen stays mounted
  // once visited — same reason the Patient tab refetches its log on focus.
  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch])
  );

  const filtered = useMemo(
    () => (filter === 'all' ? edits : edits.filter((edit) => edit.action === filter)),
    [edits, filter]
  );
  const visible = expanded ? filtered : filtered.slice(0, PAGE_SIZE);

  return (
    <View style={[styles.screen, { backgroundColor: background, paddingTop: insets.top }]}>
      <ScreenHeader title="Edit History" />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          contentWidthStyle,
          { paddingBottom: insets.bottom + 32 },
        ]}>
        <Text style={[styles.intro, { color: muted }]}>
          Changes made to {patient.name}&apos;s record after it was first written — corrected times
          and doses, profile edits, and anything deleted. Everyone on the care team can see this;
          nobody can change it.
        </Text>

        <PillSelect
          options={(Object.keys(FILTER_LABEL) as Filter[]).map((value) => ({
            value,
            label: FILTER_LABEL[value],
          }))}
          value={filter}
          onChange={(value) => value && setFilter(value)}
        />

        {loading ? (
          <ActivityIndicator style={styles.loading} />
        ) : error ? (
          <Text style={[styles.errorText, { color: danger }]}>{error}</Text>
        ) : filtered.length === 0 ? (
          <Text style={[styles.emptyText, { color: muted }]}>
            {edits.length === 0
              ? `Nothing on ${patient.name}'s record has been changed after the fact. Corrections show up here as soon as someone makes one.`
              : `No ${FILTER_LABEL[filter].toLowerCase()} yet.`}
          </Text>
        ) : (
          <View style={styles.list}>
            {visible.map((edit) => (
              <EditCard key={edit.id} edit={edit} names={names} />
            ))}
            {!expanded && filtered.length > PAGE_SIZE && (
              <Pressable
                onPress={() => setExpanded(true)}
                hitSlop={8}
                style={({ pressed }) => [styles.moreButton, pressed && styles.dim]}>
                <Text style={[styles.moreText, { color: accent }]}>
                  Show earlier changes ({filtered.length - PAGE_SIZE} more)
                </Text>
              </Pressable>
            )}
          </View>
        )}

        {!loading && !error && edits.length > 0 && (
          <Text style={[styles.footnote, { color: muted }]}>
            Times are shown in this device&apos;s time zone.
          </Text>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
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
  loading: {
    marginTop: 24,
  },
  errorText: {
    fontSize: 14,
    lineHeight: 20,
  },
  emptyText: {
    fontSize: 14,
    lineHeight: 20,
  },
  list: {
    gap: 8,
  },
  card: {
    flexDirection: 'row',
    gap: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    padding: 12,
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: {
    flex: 1,
    gap: 2,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  change: {
    fontSize: 14,
    lineHeight: 19,
  },
  cardMeta: {
    fontSize: 12,
    marginTop: 2,
  },
  moreButton: {
    alignSelf: 'center',
    paddingVertical: 10,
  },
  moreText: {
    fontSize: 14,
    fontWeight: '600',
  },
  footnote: {
    fontSize: 12,
  },
  dim: {
    opacity: 0.6,
  },
});
