import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/ui/screen-header';
import { Toast } from '@/components/ui/toast';
import { useRolePermissions } from '@/hooks/use-role-permissions';
import { useThemeColor } from '@/hooks/use-theme-color';
import { useToast } from '@/hooks/use-toast';
import { usePatientContext } from '@/lib/patient-context';
import { CAPABILITIES, type CapabilityKey, type ConfigurableRole } from '@/lib/role-capabilities';
import { ROLE_LABEL } from '@/lib/roles';
import { useResponsiveLayout } from '@/lib/responsive';

// One capability row within a role's card: label, description, and a
// Switch that saves immediately on flip — no Save button, matching the
// notifications screen's ToggleRow. `saving` disables the switch for just
// that one row while its own request is in flight, so flipping one
// capability doesn't lock the rest of the matrix.
function CapabilityRow({
  label,
  description,
  enforcedAtDb,
  value,
  saving,
  bordered,
  onValueChange,
}: {
  label: string;
  description: string;
  enforcedAtDb: boolean;
  value: boolean;
  saving: boolean;
  bordered: boolean;
  onValueChange: (value: boolean) => void;
}) {
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const accent = useThemeColor({}, 'accent');

  return (
    <View
      style={[styles.row, bordered && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: border }]}>
      <View style={styles.rowLeft}>
        <Text style={[styles.rowLabel, { color: text }]}>{label}</Text>
        <Text style={[styles.rowDescription, { color: muted }]}>{description}</Text>
        {!enforcedAtDb && (
          <Text style={[styles.rowNote, { color: muted }]}>
            Hides the control — not enforced at the database level.
          </Text>
        )}
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        disabled={saving}
        trackColor={{ true: accent, false: border }}
        thumbColor="#fff"
      />
    </View>
  );
}

export function RolePermissionsScreen() {
  const insets = useSafeAreaInsets();
  const { contentWidthStyle } = useResponsiveLayout();
  const background = useThemeColor({}, 'background');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const surface = useThemeColor({}, 'surface');
  const danger = useThemeColor({}, 'danger');

  const { patient } = usePatientContext();
  const { matrix, roles, loading, error, setCapability } = useRolePermissions(patient.id);
  const { message, action, showToast } = useToast();
  // Keyed by `${role}:${capability}` — only the row actually being written
  // shows a disabled switch while its request is in flight.
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const handleToggle = async (role: ConfigurableRole, capability: CapabilityKey, enabled: boolean) => {
    const key = `${role}:${capability}`;
    setSavingKey(key);
    const capabilityLabel = CAPABILITIES.find((c) => c.key === capability)?.label ?? capability;
    const result = await setCapability(role, capability, enabled);
    setSavingKey(null);
    if (result.error) {
      showToast(result.error);
      return;
    }
    showToast(`${capabilityLabel} ${enabled ? 'enabled' : 'disabled'} for ${ROLE_LABEL[role]}`);
  };

  return (
    <View style={[styles.screen, { backgroundColor: background, paddingTop: insets.top }]}>
      <ScreenHeader title="Permissions" />
      <ScrollView
        contentContainerStyle={[styles.content, contentWidthStyle, { paddingBottom: insets.bottom + 32 }]}>
        <Text style={[styles.intro, { color: muted }]}>
          What each role can do for {patient.name}, beyond what every active member can always do
          (view care, receive handoffs). Primary Caretaker always has full access and isn&apos;t
          shown here. Changes save immediately.
        </Text>

        {loading ? (
          <ActivityIndicator style={styles.loading} />
        ) : error ? (
          <Text style={[styles.errorText, { color: danger }]}>{error}</Text>
        ) : (
          matrix &&
          roles.map((role) => (
            <View key={role} style={styles.section}>
              <Text style={[styles.sectionTitle, { color: muted }]}>{ROLE_LABEL[role]}</Text>
              <View style={[styles.card, { backgroundColor: surface, borderColor: border }]}>
                {CAPABILITIES.map((capability, i) => (
                  <CapabilityRow
                    key={capability.key}
                    label={capability.label}
                    description={capability.description}
                    enforcedAtDb={capability.enforcedAtDb}
                    value={matrix[role][capability.key]}
                    saving={savingKey === `${role}:${capability.key}`}
                    bordered={i > 0}
                    onValueChange={(value) => handleToggle(role, capability.key, value)}
                  />
                ))}
              </View>
            </View>
          ))
        )}
      </ScrollView>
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
    paddingTop: 4,
    gap: 24,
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
    paddingHorizontal: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 12,
    gap: 12,
  },
  rowLeft: {
    flexShrink: 1,
    gap: 2,
  },
  rowLabel: {
    fontSize: 15,
    fontWeight: '600',
  },
  rowDescription: {
    fontSize: 13,
    lineHeight: 18,
  },
  rowNote: {
    fontSize: 11,
    fontStyle: 'italic',
    marginTop: 2,
  },
});
