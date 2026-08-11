import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { ScreenHeader } from '@/components/ui/screen-header';
import { useThemeColor } from '@/hooks/use-theme-color';
import { usePatientContext } from '@/lib/patient-context';
import { useResponsiveLayout } from '@/lib/responsive';

// Dedicated screen for Archived Patients, reached from a row on Profile —
// same pattern as Appearance/Notifications/Account (components/profile/*),
// rather than a list that grows directly inline on the Profile page.
export function ArchivedPatientsScreen() {
  const insets = useSafeAreaInsets();
  const { contentWidthStyle } = useResponsiveLayout();
  const router = useRouter();
  const background = useThemeColor({}, 'background');
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const surface = useThemeColor({}, 'surface');
  const border = useThemeColor({}, 'border');

  const { archivedPatients } = usePatientContext();

  return (
    <View style={[styles.screen, { backgroundColor: background, paddingTop: insets.top }]}>
      <ScreenHeader title="Archived Patients" />
      <ScrollView
        contentContainerStyle={[styles.content, contentWidthStyle, { paddingBottom: insets.bottom + 32 }]}
        showsVerticalScrollIndicator={false}>
        {archivedPatients.length === 0 ? (
          <Text style={[styles.emptyText, { color: muted }]}>
            Patients you&apos;ve archived — or that were archived by someone else on the care
            team — show up here, still fully readable.
          </Text>
        ) : (
          <View style={[styles.card, { backgroundColor: surface, borderColor: border }]}>
            {archivedPatients.map((entry, i) => (
              <Pressable
                key={entry.patientId}
                onPress={() =>
                  router.push({
                    pathname: '/archived-patient',
                    params: { id: entry.patientId, name: entry.patient.name },
                  })
                }
                style={({ pressed }) => [
                  styles.row,
                  i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: border },
                  pressed && styles.dim,
                ]}>
                <View style={styles.rowLeft}>
                  <IconSymbol name="person.fill" size={20} color={muted} />
                  <Text style={[styles.rowLabel, { color: text }]}>{entry.patient.name}</Text>
                </View>
                <IconSymbol name="chevron.right" size={18} color={muted} />
              </Pressable>
            ))}
          </View>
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
  emptyText: {
    fontSize: 15,
    lineHeight: 21,
  },
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    paddingHorizontal: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 12,
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rowLabel: {
    fontSize: 15,
    fontWeight: '600',
  },
  dim: {
    opacity: 0.6,
  },
});
