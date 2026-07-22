import { useThemePreference } from '@/lib/theme-preference-context';

// Resolves the app's active light/dark scheme from the user's Appearance
// preference (Profile > Settings > Appearance), falling back to the OS
// scheme when they've chosen "System" — see ThemePreferenceProvider.
export function useColorScheme() {
  return useThemePreference().resolvedScheme;
}
