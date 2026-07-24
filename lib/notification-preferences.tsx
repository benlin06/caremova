import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';

import {
  getPermissionStatus,
  requestPermission as requestPermissionNative,
  type PermissionStatus,
} from '@/lib/notifications';

// Per-device notification preferences (Part A #4). Stored locally in
// AsyncStorage rather than the database on purpose: these toggles govern
// *local* notification scheduling on this device (see
// hooks/use-notification-sync.ts), so they're inherently device-scoped and
// need no cross-device sync or RLS. Both default off — nothing is scheduled,
// and no OS permission is requested, until the user turns a category on.

type NotificationPreferences = {
  medicationReminders: boolean;
  shiftAlerts: boolean;
};

const STORAGE_KEY = 'carethread.notification-preferences';

const DEFAULT_PREFERENCES: NotificationPreferences = {
  medicationReminders: false,
  shiftAlerts: false,
};

type NotificationPreferencesContextValue = NotificationPreferences & {
  loaded: boolean;
  permission: PermissionStatus;
  setMedicationReminders: (value: boolean) => Promise<void>;
  setShiftAlerts: (value: boolean) => Promise<void>;
  refreshPermission: () => Promise<void>;
  requestPermission: () => Promise<PermissionStatus>;
};

const NotificationPreferencesContext = createContext<NotificationPreferencesContextValue | null>(
  null
);

export function useNotificationPreferences() {
  const ctx = useContext(NotificationPreferencesContext);
  if (!ctx) {
    throw new Error(
      'useNotificationPreferences must be used within a NotificationPreferencesProvider'
    );
  }
  return ctx;
}

export function NotificationPreferencesProvider({ children }: PropsWithChildren) {
  const [prefs, setPrefs] = useState<NotificationPreferences>(DEFAULT_PREFERENCES);
  const [loaded, setLoaded] = useState(false);
  const [permission, setPermission] = useState<PermissionStatus>('undetermined');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [stored, status] = await Promise.all([
        AsyncStorage.getItem(STORAGE_KEY),
        getPermissionStatus(),
      ]);
      if (cancelled) return;
      if (stored) {
        try {
          setPrefs({ ...DEFAULT_PREFERENCES, ...JSON.parse(stored) });
        } catch {
          // Corrupt value — fall back to defaults rather than crash.
        }
      }
      setPermission(status);
      setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const persist = useCallback(async (next: NotificationPreferences) => {
    setPrefs(next);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }, []);

  const setMedicationReminders = useCallback(
    (value: boolean) => persist({ ...prefs, medicationReminders: value }),
    [persist, prefs]
  );

  const setShiftAlerts = useCallback(
    (value: boolean) => persist({ ...prefs, shiftAlerts: value }),
    [persist, prefs]
  );

  const refreshPermission = useCallback(async () => {
    setPermission(await getPermissionStatus());
  }, []);

  const requestPermission = useCallback(async () => {
    const status = await requestPermissionNative();
    setPermission(status);
    return status;
  }, []);

  const value = useMemo(
    () => ({
      ...prefs,
      loaded,
      permission,
      setMedicationReminders,
      setShiftAlerts,
      refreshPermission,
      requestPermission,
    }),
    [prefs, loaded, permission, setMedicationReminders, setShiftAlerts, refreshPermission, requestPermission]
  );

  return (
    <NotificationPreferencesContext.Provider value={value}>
      {children}
    </NotificationPreferencesContext.Provider>
  );
}
