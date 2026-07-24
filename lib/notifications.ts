import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Linking, Platform } from 'react-native';

import { supabase } from '@/lib/supabase';

// -------------------------------------------------------------------------
// Single chokepoint for every expo-notifications call in the app.
//
// expo-notifications does not support web (see the SDK 54 docs), and the app
// is bundled for web too — so this native module lives in notifications.ts
// while notifications.web.ts provides an inert stub with the same surface.
// Metro resolves the .web.ts variant when bundling for web, guaranteeing the
// web bundle never imports expo-notifications and can't crash on it. Keep the
// two files' exported signatures in lockstep.
// -------------------------------------------------------------------------

export type PermissionStatus = 'granted' | 'denied' | 'undetermined' | 'unsupported';

// data.kind tags let us reconcile (cancel + reschedule) only the
// notifications we own, without persisting their ids anywhere.
const MED_REMINDER = 'med-reminder';
const MED_OVERDUE = 'med-overdue';
const SHIFT_ALERT = 'shift-alert';

const ANDROID_CHANNEL_ID = 'reminders';

export const isSupported = true;

export type MedReminderInput = {
  id: string;
  name: string;
  dosage: string | null;
  frequency: 'daily' | 'weekly';
  days: number[];
  times: string[]; // "HH:MM" 24-hour
};

// The 24h threshold for the long-running-shift alert (Part A #3). A full day
// is a deliberate choice: caretaker shifts here can legitimately run long
// (overnight, back-to-back), so anything shorter would nag during normal
// use; 24h reliably means "you almost certainly forgot to end this."
export const SHIFT_ALERT_THRESHOLD_MS = 24 * 60 * 60 * 1000;

// How long a scheduled dose can go unlogged before the overdue follow-up
// fires (Part A #2). Reconciled while the app is foregrounded — see
// hooks/use-notification-sync.ts.
export const OVERDUE_THRESHOLD_MS = 60 * 60 * 1000;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

async function ensureAndroidChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
    name: 'Reminders',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
  });
}

function toPermissionStatus(status: Notifications.PermissionStatus): PermissionStatus {
  if (status === 'granted') return 'granted';
  if (status === 'undetermined') return 'undetermined';
  return 'denied';
}

export async function getPermissionStatus(): Promise<PermissionStatus> {
  const settings = await Notifications.getPermissionsAsync();
  return toPermissionStatus(settings.status);
}

// Prompts the OS permission dialog. Called contextually (when a user first
// enables a reminder), never on app launch.
export async function requestPermission(): Promise<PermissionStatus> {
  await ensureAndroidChannel();
  const settings = await Notifications.requestPermissionsAsync();
  return toPermissionStatus(settings.status);
}

export function openSystemSettings() {
  Linking.openSettings();
}

function resolveProjectId(): string | undefined {
  return Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
}

// Registers this device's Expo push token against the user row so a backend
// send job could target them (Part A #1). Best-effort: an Expo push token
// requires an EAS projectId, which this project doesn't have configured yet,
// so on a bare `expo start` this returns a clear error rather than throwing.
// Local notifications (reminders, shift alert) don't depend on this and work
// regardless.
export async function registerPushToken(
  userId: string
): Promise<{ token: string | null; error: string | null }> {
  if (!Device.isDevice) {
    return { token: null, error: 'Push tokens require a physical device.' };
  }
  const projectId = resolveProjectId();
  if (!projectId) {
    return {
      token: null,
      error: 'No EAS projectId configured — cannot obtain an Expo push token.',
    };
  }
  try {
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    const { error } = await supabase
      .from('user')
      .update({ push_token: token, push_token_updated_at: new Date().toISOString() })
      .eq('id', userId);
    if (error) return { token: null, error: error.message };
    return { token, error: null };
  } catch (e) {
    return { token: null, error: e instanceof Error ? e.message : 'Failed to get push token.' };
  }
}

async function cancelByKind(kind: string) {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((req) => req.content.data?.kind === kind)
      .map((req) => Notifications.cancelScheduledNotificationAsync(req.identifier))
  );
}

function medBody(med: MedReminderInput): string {
  return med.dosage ? `${med.name} · ${med.dosage}` : med.name;
}

// Cancels all existing med reminders and reschedules from the current active
// medication list. Idempotent — safe to call on every schedule/permission
// change. Only meds carrying reminder times produce notifications.
export async function syncMedicationReminders(meds: MedReminderInput[]): Promise<void> {
  await ensureAndroidChannel();
  await cancelByKind(MED_REMINDER);

  for (const med of meds) {
    for (const time of med.times) {
      const [hour, minute] = time.split(':').map(Number);
      if (Number.isNaN(hour) || Number.isNaN(minute)) continue;
      const content = {
        title: 'Medication due',
        body: medBody(med),
        data: { kind: MED_REMINDER, medicationId: med.id },
      };

      if (med.frequency === 'weekly') {
        for (const day of med.days) {
          await Notifications.scheduleNotificationAsync({
            content,
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
              weekday: day + 1, // JS getDay() 0=Sun -> Expo weekday 1=Sun
              hour,
              minute,
              channelId: ANDROID_CHANNEL_ID,
            },
          });
        }
      } else {
        await Notifications.scheduleNotificationAsync({
          content,
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DAILY,
            hour,
            minute,
            channelId: ANDROID_CHANNEL_ID,
          },
        });
      }
    }
  }
}

// Immediate "still not logged" nudge for a dose that's overdue past
// OVERDUE_THRESHOLD_MS. Recurring triggers can't know log state, so this is
// fired by the foreground reconciler (deduped per dose/day there).
export async function presentOverdueReminder(med: {
  id: string;
  name: string;
  dosage: string | null;
}): Promise<void> {
  await ensureAndroidChannel();
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Dose overdue',
      body: `${med.dosage ? `${med.name} · ${med.dosage}` : med.name} hasn't been logged yet.`,
      data: { kind: MED_OVERDUE, medicationId: med.id },
    },
    trigger: null,
  });
}

// Schedules (or clears) the single long-running-shift alert. Pass the active
// shift's start time, or null when no shift is running. If the shift is
// already past the threshold, the alert fires immediately.
export async function syncShiftAlert(
  activeShift: { startedAt: string } | null
): Promise<void> {
  await ensureAndroidChannel();
  await cancelByKind(SHIFT_ALERT);
  if (!activeShift) return;

  const fireAt = new Date(activeShift.startedAt).getTime() + SHIFT_ALERT_THRESHOLD_MS;
  const content = {
    title: 'Shift still running',
    body: "Your shift has been active for 24 hours. End it if you're no longer on.",
    data: { kind: SHIFT_ALERT },
  };

  if (fireAt <= Date.now()) {
    await Notifications.scheduleNotificationAsync({ content, trigger: null });
    return;
  }
  await Notifications.scheduleNotificationAsync({
    content,
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: fireAt,
      channelId: ANDROID_CHANNEL_ID,
    },
  });
}

// Clears everything we scheduled — used when the user turns a category off.
export async function clearMedicationReminders(): Promise<void> {
  await cancelByKind(MED_REMINDER);
}

export async function clearShiftAlert(): Promise<void> {
  await cancelByKind(SHIFT_ALERT);
}
