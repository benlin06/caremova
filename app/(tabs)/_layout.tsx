import { Tabs } from 'expo-router';

import { NotificationSync } from '@/components/notification-sync';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { useThemeColor } from '@/hooks/use-theme-color';
import { PatientProvider } from '@/lib/patient-context';

export default function TabsLayout() {
  const accent = useThemeColor({}, 'accent');
  const muted = useThemeColor({}, 'muted');
  const background = useThemeColor({}, 'background');
  const border = useThemeColor({}, 'border');

  return (
    <PatientProvider>
      <NotificationSync />
      <Tabs
        // Default is 'firstRoute', which would always send the Logs/Settings
        // back button to the Shift tab regardless of where the user came
        // from. 'history' returns to whichever tab was actually focused
        // before the hidden screen was opened.
        backBehavior="history"
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: accent,
          tabBarInactiveTintColor: muted,
          tabBarStyle: { backgroundColor: background, borderTopColor: border },
        }}>
        <Tabs.Screen
          name="index"
          options={{
            title: 'Shift',
            tabBarIcon: ({ color, size }) => <IconSymbol name="house.fill" size={size} color={color} />,
          }}
        />
        <Tabs.Screen
          name="patient"
          options={{
            title: 'Patient',
            tabBarIcon: ({ color, size }) => <IconSymbol name="person.fill" size={size} color={color} />,
          }}
        />
        {/* Replaced the Messages tab. The message table, its RLS, and
            hooks/use-messages.ts + components/messages/messages-screen.tsx
            are all deliberately left in place, unrouted, in case messaging
            comes back — nothing here deletes a message. */}
        <Tabs.Screen
          name="calendar"
          options={{
            title: 'Calendar',
            tabBarIcon: ({ color, size }) => <IconSymbol name="calendar" size={size} color={color} />,
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            title: 'Profile',
            tabBarIcon: ({ color, size }) => (
              <IconSymbol name="person.crop.circle.fill" size={size} color={color} />
            ),
          }}
        />
        {/* Reachable via router.push, hidden from the tab bar with href: null. */}
        <Tabs.Screen name="settings-appearance" options={{ href: null }} />
        <Tabs.Screen name="settings-notifications" options={{ href: null }} />
        <Tabs.Screen name="settings-account" options={{ href: null }} />
        <Tabs.Screen name="settings-change-email" options={{ href: null }} />
        <Tabs.Screen name="settings-change-password" options={{ href: null }} />
        <Tabs.Screen name="settings-archived-patients" options={{ href: null }} />
        <Tabs.Screen name="invites" options={{ href: null }} />
        <Tabs.Screen name="reports" options={{ href: null }} />
        <Tabs.Screen name="audit" options={{ href: null }} />
        <Tabs.Screen name="patient-permissions" options={{ href: null }} />
      </Tabs>
    </PatientProvider>
  );
}
