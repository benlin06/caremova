import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AddMedicationSheet } from '@/components/shift/add-medication-sheet';
import { Toast } from '@/components/ui/toast';
import { useCareTeam, type MembershipRole } from '@/hooks/use-care-team';
import { useMedications } from '@/hooks/use-medications';
import { useThemeColor } from '@/hooks/use-theme-color';
import { useToast } from '@/hooks/use-toast';
import { formatDob } from '@/lib/format-time';
import { usePatientContext } from '@/lib/patient-context';

const ROLE_LABEL: Record<MembershipRole, string> = {
  primary_caretaker: 'Primary Caretaker',
  caretaker: 'Caretaker',
  family: 'Family',
  family_admin: 'Family Admin',
};

function SectionCard({
  title,
  headerRight,
  children,
}: {
  title: string;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
}) {
  const surface = useThemeColor({}, 'surface');
  const border = useThemeColor({}, 'border');
  const muted = useThemeColor({}, 'muted');

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: muted }]}>{title}</Text>
        {headerRight}
      </View>
      <View style={[styles.card, { backgroundColor: surface, borderColor: border }]}>
        {children}
      </View>
    </View>
  );
}

export function PatientProfileScreen() {
  const insets = useSafeAreaInsets();
  const background = useThemeColor({}, 'background');
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const accent = useThemeColor({}, 'accent');

  const { patient } = usePatientContext();
  const { medications, loading: medsLoading, addMedication } = useMedications(patient.id);
  const { members, loading: teamLoading } = useCareTeam(patient.id);
  const { message, showToast } = useToast();
  const [addVisible, setAddVisible] = useState(false);

  return (
    <View style={[styles.screen, { backgroundColor: background, paddingTop: insets.top }]}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
        keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Text style={[styles.name, { color: text }]}>{patient.name}</Text>
          {patient.dob && (
            <Text style={[styles.dob, { color: muted }]}>Born {formatDob(patient.dob)}</Text>
          )}
        </View>

        {patient.primary_conditions && (
          <SectionCard title="Primary Conditions">
            <Text style={[styles.bodyText, { color: text }]}>{patient.primary_conditions}</Text>
          </SectionCard>
        )}

        <SectionCard
          title="Medications"
          headerRight={
            <Pressable onPress={() => setAddVisible(true)} hitSlop={8}>
              <Text style={[styles.addLink, { color: accent }]}>+ Add</Text>
            </Pressable>
          }>
          {medsLoading ? (
            <ActivityIndicator />
          ) : medications.length === 0 ? (
            <Text style={[styles.bodyText, { color: muted }]}>No medications yet.</Text>
          ) : (
            medications.map((med, i) => (
              <View
                key={med.id}
                style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: border }]}>
                <Text style={[styles.rowTitle, { color: text }]}>{med.name}</Text>
                {med.dosage && <Text style={[styles.rowMeta, { color: muted }]}>{med.dosage}</Text>}
              </View>
            ))
          )}
        </SectionCard>

        <SectionCard title="Care Team">
          {teamLoading ? (
            <ActivityIndicator />
          ) : members.length === 0 ? (
            <Text style={[styles.bodyText, { color: muted }]}>No care team members yet.</Text>
          ) : (
            members.map((member, i) => (
              <View
                key={member.id}
                style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: border }]}>
                <Text style={[styles.rowTitle, { color: text }]}>{member.name}</Text>
                <Text style={[styles.rowMeta, { color: muted }]}>{ROLE_LABEL[member.role]}</Text>
              </View>
            ))
          )}
        </SectionCard>
      </ScrollView>

      <AddMedicationSheet
        visible={addVisible}
        onClose={() => setAddVisible(false)}
        onAdd={async (fields) => {
          const result = await addMedication(fields);
          if (!result.error) showToast(`${fields.name} added`);
          return result;
        }}
      />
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
  header: {
    gap: 2,
  },
  name: {
    fontSize: 24,
    fontWeight: '700',
  },
  dob: {
    fontSize: 14,
  },
  section: {
    gap: 8,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  addLink: {
    fontSize: 14,
    fontWeight: '600',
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  rowMeta: {
    fontSize: 13,
  },
});
