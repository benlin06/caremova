import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LogEntryRow } from '@/components/logs/log-entry-row';
import { CollapsibleContactRow } from '@/components/patient/collapsible-contact-row';
import { ScreenHeader } from '@/components/ui/screen-header';
import { useActivityLog } from '@/hooks/use-activity-log';
import { useAppUser } from '@/hooks/use-app-user';
import { useCareTeam } from '@/hooks/use-care-team';
import { useMedications } from '@/hooks/use-medications';
import { usePatientById } from '@/hooks/use-patient';
import { useThemeColor } from '@/hooks/use-theme-color';
import { parseConditions } from '@/lib/conditions';
import { useResponsiveLayout } from '@/lib/responsive';
import { computeAge, formatDob } from '@/lib/format-time';
import { ROLE_LABEL } from '@/lib/roles';
import { supabase } from '@/lib/supabase';

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

function formatAgeSex(dob: string | null, sex: string | null): string | null {
  const parts: string[] = [];
  if (dob) parts.push(String(computeAge(dob)));
  if (sex) parts.push(sex[0].toUpperCase());
  return parts.length > 0 ? parts.join(', ') : null;
}

function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  const surface = useThemeColor({}, 'surface');
  const border = useThemeColor({}, 'border');
  const muted = useThemeColor({}, 'muted');

  return (
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, { color: muted }]}>{title}</Text>
      <View style={[styles.card, { backgroundColor: surface, borderColor: border }]}>{children}</View>
    </View>
  );
}

// Read-only view of a patient whose primary_caretaker has archived them
// (patient.status = 'archived') — reached from the Archived Patients section
// on Profile / CreatePatientScreen. Deliberately outside the (tabs) group
// and PatientProvider/usePatientContext: that context always resolves to
// the caller's one *active* patient, and an archived patient is explicitly
// not that. Fetches everything directly by id instead — patient_membership
// is untouched by archiving, so RLS still allows any team member who was
// active at archive time to read it all (patient, medications, care team,
// activity log), same as before. No edit/add/invite/delete affordances:
// this screen only ever renders data.
export function ArchivedPatientScreen() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const patientId = typeof id === 'string' ? id : null;
  const router = useRouter();

  const insets = useSafeAreaInsets();
  const { contentWidthStyle } = useResponsiveLayout();
  const background = useThemeColor({}, 'background');
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const accent = useThemeColor({}, 'accent');
  const accentSoft = useThemeColor({}, 'accentSoft');
  const warningSoft = useThemeColor({}, 'warningSoft');
  const warning = useThemeColor({}, 'warning');
  const danger = useThemeColor({}, 'danger');

  const { user } = useAppUser();
  const { patient, loading: patientLoading, error: patientError } = usePatientById(patientId);
  const { medications, loading: medsLoading } = useMedications(patientId);
  const { members, loading: teamLoading } = useCareTeam(patientId);
  const { entries: logEntries, loading: logsLoading } = useActivityLog(patientId);
  const [unarchiving, setUnarchiving] = useState(false);
  const [unarchiveError, setUnarchiveError] = useState<string | null>(null);

  const displayName = patient?.name ?? name ?? 'Patient';
  const ageSex = patient ? formatAgeSex(patient.dob, patient.sex) : null;
  const conditions = patient ? parseConditions(patient.primary_conditions) : [];
  const hasEmergencyContact = !!(patient?.emergency_contact_name || patient?.emergency_contact_phone);
  const hasPrimaryDoctor = !!(patient?.primary_doctor_name || patient?.primary_doctor_phone);
  // Restricted to whoever was primary_caretaker at the moment this patient
  // was archived (Patient.archived_by), not whoever holds that role now —
  // see the comment on unarchive_patient() in
  // 20260724020000_patient_unarchive.sql for why those can differ.
  const canUnarchive = !!(patient && user && patient.archived_by === user.id);

  const handleUnarchive = async () => {
    if (!patientId || unarchiving) return;
    setUnarchiving(true);
    setUnarchiveError(null);
    const { error } = await supabase.rpc('unarchive_patient', { p_patient_id: patientId });
    setUnarchiving(false);
    if (error) {
      setUnarchiveError(error.message);
      return;
    }
    // This patient is now active again and belongs back in the tab tree,
    // which lib/patient-context.tsx (outside this screen entirely) owns —
    // simplest way there is to leave this stack and let it refetch fresh.
    router.replace('/');
  };

  return (
    <View style={[styles.screen, { backgroundColor: background, paddingTop: insets.top }]}>
      <ScreenHeader title={displayName} />
      {patientLoading ? (
        <View style={styles.centered}>
          <ActivityIndicator />
        </View>
      ) : patientError || !patient ? (
        <View style={styles.centered}>
          <Text style={[styles.bodyText, { color: muted }]}>
            {patientError ?? "This patient couldn't be found."}
          </Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={[styles.content, contentWidthStyle, { paddingBottom: insets.bottom + 32 }]}>
          <View style={[styles.archivedBanner, { backgroundColor: warningSoft }]}>
            <Text style={[styles.archivedBannerText, { color: warning }]}>
              Archived — read-only. This patient no longer appears in anyone&apos;s active patient list.
            </Text>
          </View>

          {canUnarchive && (
            <View style={styles.unarchiveSection}>
              <Pressable
                onPress={handleUnarchive}
                disabled={unarchiving}
                style={({ pressed }) => [
                  styles.unarchiveButton,
                  { backgroundColor: accent },
                  (pressed || unarchiving) && styles.dim,
                ]}>
                {unarchiving ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.unarchiveButtonText}>Unarchive Patient</Text>
                )}
              </Pressable>
              {unarchiveError && <Text style={[styles.unarchiveError, { color: danger }]}>{unarchiveError}</Text>}
            </View>
          )}

          <View style={styles.header}>
            <View style={styles.headerIdentity}>
              <Text style={[styles.name, { color: text }]}>{patient.name}</Text>
              {ageSex && <Text style={[styles.ageSex, { color: muted }]}>{ageSex}</Text>}
            </View>
            {patient.dob && <Text style={[styles.dob, { color: muted }]}>Born {formatDob(patient.dob)}</Text>}
          </View>

          {conditions.length > 0 && (
            <SectionCard title="Primary Conditions">
              <View style={styles.conditionsRow}>
                {conditions.map((condition, i) => (
                  <View key={`${condition}-${i}`} style={[styles.conditionTag, { backgroundColor: border }]}>
                    <Text style={[styles.conditionTagText, { color: text }]}>{condition}</Text>
                  </View>
                ))}
              </View>
            </SectionCard>
          )}

          {(hasEmergencyContact || hasPrimaryDoctor) && (
            <SectionCard title="Emergency Contact">
              {hasEmergencyContact && (
                <CollapsibleContactRow
                  name={patient.emergency_contact_name}
                  phone={patient.emergency_contact_phone}
                  fallbackLabel="Emergency contact"
                />
              )}
              {hasPrimaryDoctor && (
                <CollapsibleContactRow
                  name={patient.primary_doctor_name}
                  phone={patient.primary_doctor_phone}
                  fallbackLabel="Primary doctor"
                  bordered={hasEmergencyContact}
                />
              )}
            </SectionCard>
          )}

          <SectionCard title="Medications">
            {medsLoading ? (
              <ActivityIndicator />
            ) : medications.length === 0 ? (
              <Text style={[styles.bodyText, { color: muted }]}>No medications.</Text>
            ) : (
              medications.map((med, i) => (
                <View
                  key={med.id}
                  style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: border }]}>
                  <View style={styles.rowLeft}>
                    <Text style={[styles.rowTitle, { color: text }]}>{med.name}</Text>
                    {med.dosage && <Text style={[styles.rowMeta, { color: muted }]}>{med.dosage}</Text>}
                  </View>
                </View>
              ))
            )}
          </SectionCard>

          <SectionCard title="Care Team">
            {teamLoading ? (
              <ActivityIndicator />
            ) : members.length === 0 ? (
              <Text style={[styles.bodyText, { color: muted }]}>No care team members.</Text>
            ) : (
              members.map((member, i) => (
                <View
                  key={member.id}
                  style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: border }]}>
                  <View style={styles.memberIdentity}>
                    <View style={[styles.memberAvatar, { backgroundColor: accentSoft }]}>
                      <Text style={[styles.memberAvatarText, { color: accent }]}>{initials(member.name)}</Text>
                    </View>
                    <Text style={[styles.rowTitle, { color: text }]}>{member.name}</Text>
                  </View>
                  <Text style={[styles.rowMeta, { color: muted }]}>{ROLE_LABEL[member.role]}</Text>
                </View>
              ))
            )}
          </SectionCard>

          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: muted }]}>Activity Log</Text>
            {logsLoading ? (
              <ActivityIndicator />
            ) : logEntries.length === 0 ? (
              <Text style={[styles.bodyText, { color: muted }]}>Nothing logged for {patient.name}.</Text>
            ) : (
              <View style={styles.logList}>
                {logEntries.map((entry) => (
                  <LogEntryRow key={entry.id} entry={entry} />
                ))}
              </View>
            )}
          </View>
        </ScrollView>
      )}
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
    paddingHorizontal: 32,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 4,
    gap: 24,
  },
  archivedBanner: {
    borderRadius: 12,
    padding: 12,
  },
  archivedBannerText: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
  unarchiveSection: {
    gap: 8,
  },
  unarchiveButton: {
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  unarchiveButtonText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
  },
  unarchiveError: {
    fontSize: 13,
  },
  dim: {
    opacity: 0.6,
  },
  header: {
    gap: 2,
  },
  headerIdentity: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  name: {
    fontSize: 24,
    fontWeight: '700',
  },
  ageSex: {
    fontSize: 16,
    fontWeight: '600',
  },
  dob: {
    fontSize: 14,
  },
  section: {
    gap: 8,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    padding: 4,
  },
  bodyText: {
    fontSize: 15,
    lineHeight: 21,
    padding: 12,
  },
  conditionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    padding: 12,
  },
  conditionTag: {
    borderRadius: 16,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  conditionTagText: {
    fontSize: 14,
    fontWeight: '600',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  rowLeft: {
    flexShrink: 1,
    gap: 1,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  rowMeta: {
    fontSize: 13,
  },
  memberIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 1,
  },
  memberAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberAvatarText: {
    fontSize: 13,
    fontWeight: '700',
  },
  logList: {
    gap: 8,
  },
});
