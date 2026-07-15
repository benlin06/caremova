import { Tabs } from 'expo-router';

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
      <Tabs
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
        <Tabs.Screen
          name="messages"
          options={{
            title: 'Messages',
            tabBarIcon: ({ color, size }) => <IconSymbol name="message.fill" size={size} color={color} />,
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
      </Tabs>
    </PatientProvider>
  );
}
