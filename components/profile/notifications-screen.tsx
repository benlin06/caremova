import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Platform, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/ui/screen-header';
import { useThemeColor } from '@/hooks/use-theme-color';
import { useNotificationPreferences } from '@/lib/notification-preferences';
import { useResponsiveLayout } from '@/lib/responsive';
import { openSystemSettings } from '@/lib/notifications';

function ToggleRow({
  label,
  description,
  value,
  disabled,
  onValueChange,
  bordered,
}: {
  label: string;
  description: string;
  value: boolean;
  disabled?: boolean;
  onValueChange: (value: boolean) => void;
  bordered?: boolean;
}) {
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const accent = useThemeColor({}, 'accent');

  return (
    <View
      style={[
        styles.row,
        bordered && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: border },
      ]}>
      <View style={styles.rowLeft}>
        <Text style={[styles.rowLabel, { color: text }]}>{label}</Text>
        <Text style={[styles.rowDescription, { color: muted }]}>{description}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        trackColor={{ true: accent, false: border }}
        thumbColor="#fff"
      />
    </View>
  );
}

// Notifications settings (Part A #4): independent toggles for medication
// reminders and long-running-shift alerts, plus live OS permission status
// and a shortcut into system settings when permission isn't granted.
export function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const { contentWidthStyle } = useResponsiveLayout();
  const background = useThemeColor({}, 'background');
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const surface = useThemeColor({}, 'surface');
  const accent = useThemeColor({}, 'accent');
  const danger = useThemeColor({}, 'danger');

  const {
    medicationReminders,
    shiftAlerts,
    permission,
    setMedicationReminders,
    setShiftAlerts,
    refreshPermission,
    requestPermission,
  } = useNotificationPreferences();
  const [notice, setNotice] = useState<string | null>(null);

  // Permission can change while the app is backgrounded (user toggles it in
  // system settings), so re-check whenever this screen regains focus.
  useFocusEffect(
    useCallback(() => {
      refreshPermission();
    }, [refreshPermission])
  );

  const unsupported = permission === 'unsupported';
  const denied = permission === 'denied';

  // Turning a category on is the contextual moment we ask for OS permission
  // (never on app launch). Turning off never needs permission.
  const enable = async (apply: (value: boolean) => Promise<void>, value: boolean) => {
    setNotice(null);
    if (!value) {
      await apply(false);
      return;
    }
    if (unsupported) {
      setNotice('Notifications are not supported in this browser. Try the mobile app.');
      return;
    }
    if (permission === 'granted') {
      await apply(true);
      return;
    }
    if (permission === 'denied') {
      setNotice('Notifications are turned off in system settings. Enable them there first.');
      return;
    }
    const status = await requestPermission();
    if (status === 'granted') {
      await apply(true);
    } else {
      setNotice('Notification permission was not granted, so reminders stay off.');
    }
  };

  const permissionLabel: Record<typeof permission, string> = {
    granted: 'Allowed',
    denied: 'Not allowed',
    undetermined: 'Not requested yet',
    unsupported: 'Unsupported on this platform',
  };
  const permissionColor = permission === 'granted' ? accent : denied || unsupported ? danger : muted;

  return (
    <View style={[styles.screen, { backgroundColor: background, paddingTop: insets.top }]}>
      <ScreenHeader title="Notifications" />
      <View style={[styles.content, contentWidthStyle]}>
        <View style={[styles.card, { backgroundColor: surface, borderColor: border }]}>
          <ToggleRow
            label="Medication reminders"
            description="Remind me when a scheduled dose is due, and if it's still not logged an hour later."
            value={medicationReminders}
            disabled={unsupported}
            onValueChange={(value) => enable(setMedicationReminders, value)}
          />
          <ToggleRow
            label="Shift alerts"
            description="Remind me to end a shift that's been running for 24 hours."
            value={shiftAlerts}
            disabled={unsupported}
            onValueChange={(value) => enable(setShiftAlerts, value)}
            bordered
          />
        </View>

        {notice && <Text style={[styles.notice, { color: danger }]}>{notice}</Text>}

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: muted }]}>Permission</Text>
          <View style={[styles.card, { backgroundColor: surface, borderColor: border }]}>
            <View style={styles.row}>
              <Text style={[styles.rowLabel, { color: text }]}>System permission</Text>
              <Text style={[styles.status, { color: permissionColor }]}>
                {permissionLabel[permission]}
              </Text>
            </View>
            {(denied || permission === 'undetermined') && !unsupported && Platform.OS !== 'web' && (
              <Pressable
                onPress={openSystemSettings}
                style={({ pressed }) => [
                  styles.row,
                  { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: border },
                  pressed && styles.dim,
                ]}>
                <Text style={[styles.rowLabel, { color: accent }]}>Open system settings</Text>
              </Pressable>
            )}
          </View>
          {unsupported && (
            <Text style={[styles.hint, { color: muted }]}>
              Push and reminder notifications run on the iOS and Android apps, not the web build.
            </Text>
          )}
        </View>
      </View>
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
    gap: 20,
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
    gap: 12,
  },
  rowLeft: {
    flexShrink: 1,
    gap: 2,
  },
  rowLabel: {
    fontSize: 16,
    fontWeight: '600',
  },
  rowDescription: {
    fontSize: 13,
    lineHeight: 18,
  },
  status: {
    fontSize: 15,
    fontWeight: '600',
  },
  notice: {
    fontSize: 14,
    lineHeight: 19,
    marginTop: -8,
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
  hint: {
    fontSize: 13,
    lineHeight: 18,
  },
  dim: {
    opacity: 0.6,
  },
});
