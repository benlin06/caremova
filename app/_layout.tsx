import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, View } from 'react-native';
import 'react-native-reanimated';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { AuthProvider, useAuth } from '@/lib/auth-context';
import { NotificationPreferencesProvider } from '@/lib/notification-preferences';
import { ThemePreferenceProvider } from '@/lib/theme-preference-context';

function RootNavigator() {
  const { session, isLoading } = useAuth();

  if (isLoading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <Stack>
      <Stack.Protected guard={!!session}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        {/* Read-only archived-patient view, reachable from Profile /
            CreatePatientScreen's Archived Patients section. Registered
            outside (tabs) on purpose — it must stay reachable even for a
            user with zero active patients, who never mounts PatientProvider's
            <Tabs> tree at all (see lib/patient-context.tsx). */}
        <Stack.Screen name="archived-patient" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={!session}>
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      </Stack.Protected>
      {/* Neither of these is inside a Protected group on purpose — see the
          comments atop app/reset-password.tsx and app/confirm-email.tsx for
          why they must stay reachable across the session flip that happens
          mid-flow when an emailed link resolves. */}
      <Stack.Screen name="reset-password" options={{ headerShown: false }} />
      <Stack.Screen name="confirm-email" options={{ headerShown: false }} />
    </Stack>
  );
}

function AppShell() {
  const colorScheme = useColorScheme();

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AuthProvider>
        <RootNavigator />
      </AuthProvider>
      <StatusBar style="auto" />
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <ThemePreferenceProvider>
      <NotificationPreferencesProvider>
        <AppShell />
      </NotificationPreferencesProvider>
    </ThemePreferenceProvider>
  );
}
