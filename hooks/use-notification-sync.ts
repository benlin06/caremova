import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { effectiveSchedule, isDueOn, parseTime, type MedicationSchedule } from '@/lib/medication-schedule';
import {
  clearMedicationReminders,
  clearShiftAlert,
  OVERDUE_THRESHOLD_MS,
  presentOverdueReminder,
  registerPushToken,
  syncMedicationReminders,
  syncShiftAlert,
  type MedReminderInput,
  type PermissionStatus,
} from '@/lib/notifications';
import { supabase } from '@/lib/supabase';

type SyncArgs = {
  patientId: string | null;
  userId: string | null;
  medicationReminders: boolean;
  shiftAlerts: boolean;
  permission: PermissionStatus;
};

const OVERDUE_NOTIFIED_KEY = 'caremova.overdue-notified';

function startOfTodayIso() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

function todayStamp() {
  return new Date().toISOString().slice(0, 10);
}

// Reconciles local notification scheduling with the user's preferences and
// the current data (active meds, active shift). Runs on mount, whenever the
// inputs change, and each time the app returns to the foreground — the last
// of which is also when the overdue follow-up (Part A #2) gets a chance to
// fire, since a recurring OS trigger can't itself check whether a dose was
// logged. All scheduling is a no-op on web (see lib/notifications.web.ts).
export function useNotificationSync({
  patientId,
  userId,
  medicationReminders,
  shiftAlerts,
  permission,
}: SyncArgs) {
  const registeredFor = useRef<string | null>(null);

  const reconcileOverdue = useCallback(async (meds: MedReminderInput[]) => {
    const { data: logs } = await supabase
      .from('medication_log')
      .select('medication_id')
      .gte('administered_time', startOfTodayIso());
    const loggedToday = new Set((logs ?? []).map((l) => l.medication_id as string));

    const raw = await AsyncStorage.getItem(OVERDUE_NOTIFIED_KEY);
    let notified: Record<string, boolean> = {};
    try {
      notified = raw ? JSON.parse(raw) : {};
    } catch {
      notified = {};
    }

    const now = Date.now();
    const today = new Date();
    let changed = false;

    for (const med of meds) {
      if (loggedToday.has(med.id)) continue;
      const key = `${med.id}:${todayStamp()}`;
      if (notified[key]) continue;

      // Earliest due time today that's now past its overdue grace window.
      const overdue = med.times.some((time) => {
        const parsed = parseTime(time);
        if (!parsed) return false;
        const due = new Date(today);
        due.setHours(parsed.hour, parsed.minute, 0, 0);
        return now - due.getTime() > OVERDUE_THRESHOLD_MS;
      });
      if (!overdue) continue;

      await presentOverdueReminder({ id: med.id, name: med.name, dosage: med.dosage });
      notified[key] = true;
      changed = true;
    }

    // Prune stale days so the map doesn't grow forever.
    const stamp = todayStamp();
    for (const key of Object.keys(notified)) {
      if (!key.endsWith(stamp)) {
        delete notified[key];
        changed = true;
      }
    }
    if (changed) await AsyncStorage.setItem(OVERDUE_NOTIFIED_KEY, JSON.stringify(notified));
  }, []);

  const sync = useCallback(async () => {
    if (!patientId || !userId) return;

    // Never scheduled unless the OS permission is actually granted.
    if (permission !== 'granted') {
      await Promise.all([clearMedicationReminders(), clearShiftAlert()]);
      return;
    }

    // Register (once per user) so a backend could push to this device.
    if (registeredFor.current !== userId) {
      registeredFor.current = userId;
      registerPushToken(userId).catch(() => {});
    }

    if (medicationReminders) {
      const { data } = await supabase
        .from('medication')
        .select('id, name, dosage, schedule')
        .eq('patient_id', patientId)
        .eq('active', true);
      const today = new Date();
      const meds: MedReminderInput[] = (data ?? [])
        .map((row) => {
          const schedule = (row.schedule ?? null) as MedicationSchedule | null;
          return {
            id: row.id as string,
            name: row.name as string,
            dosage: (row.dosage ?? null) as string | null,
            frequency: schedule?.frequency ?? 'daily',
            days: schedule?.days ?? [],
            times: effectiveSchedule(schedule).times,
          };
        })
        .filter((med) => med.times.length > 0);

      await syncMedicationReminders(meds);
      await reconcileOverdue(meds.filter((med) => isDueOn({ frequency: med.frequency, days: med.days }, today)));
    } else {
      await clearMedicationReminders();
    }

    if (shiftAlerts) {
      const { data } = await supabase
        .from('shift')
        .select('started_at')
        .eq('patient_id', patientId)
        .eq('caretaker_id', userId)
        .is('ended_at', null)
        .order('started_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      await syncShiftAlert(data ? { startedAt: data.started_at as string } : null);
    } else {
      await clearShiftAlert();
    }
  }, [patientId, userId, permission, medicationReminders, shiftAlerts, reconcileOverdue]);

  useEffect(() => {
    sync();
  }, [sync]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync();
    });
    return () => subscription.remove();
  }, [sync]);
}
