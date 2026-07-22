import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useState, type PropsWithChildren } from 'react';

import { useSystemColorScheme } from '@/hooks/use-system-color-scheme';

export type ThemePreference = 'light' | 'dark' | 'system';
export type ResolvedScheme = 'light' | 'dark';

const STORAGE_KEY = 'carethread.themePreference';

type ThemePreferenceContextValue = {
  preference: ThemePreference;
  resolvedScheme: ResolvedScheme;
  setPreference: (preference: ThemePreference) => void;
};

const ThemePreferenceContext = createContext<ThemePreferenceContextValue | null>(null);

export function useThemePreference() {
  const ctx = useContext(ThemePreferenceContext);
  if (!ctx) throw new Error('useThemePreference must be used within a ThemePreferenceProvider');
  return ctx;
}

// Every existing consumer of hooks/use-color-scheme.ts (useThemeColor and a
// handful of direct callers) reads through this provider now, so choosing
// Light/Dark/System in Profile > Settings > Appearance repaints the whole
// app immediately with no other code needing to change.
export function ThemePreferenceProvider({ children }: PropsWithChildren) {
  const systemScheme = useSystemColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>('system');

  // AsyncStorage is async, so the app briefly renders with the system
  // scheme on launch before the persisted choice loads — the same
  // one-frame trade-off the web hydration guard in
  // use-system-color-scheme.web.ts already accepts.
  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((stored) => {
      if (stored === 'light' || stored === 'dark' || stored === 'system') {
        setPreferenceState(stored);
      }
    });
  }, []);

  const setPreference = (next: ThemePreference) => {
    setPreferenceState(next);
    AsyncStorage.setItem(STORAGE_KEY, next);
  };

  const resolvedScheme: ResolvedScheme = preference === 'system' ? (systemScheme ?? 'light') : preference;

  return (
    <ThemePreferenceContext.Provider value={{ preference, resolvedScheme, setPreference }}>
      {children}
    </ThemePreferenceContext.Provider>
  );
}
