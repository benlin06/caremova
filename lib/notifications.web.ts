// Web stub for lib/notifications.ts — expo-notifications has no web support,
// so on web every entry point is inert and permissions report 'unsupported'.
// Metro serves this file for the web bundle in place of notifications.ts;
// keep the exported surface identical to that file.

export type PermissionStatus = 'granted' | 'denied' | 'undetermined' | 'unsupported';

export type MedReminderInput = {
  id: string;
  name: string;
  dosage: string | null;
  frequency: 'daily' | 'weekly';
  days: number[];
  times: string[];
};

export const isSupported = false;

export const SHIFT_ALERT_THRESHOLD_MS = 24 * 60 * 60 * 1000;
export const OVERDUE_THRESHOLD_MS = 60 * 60 * 1000;

export async function getPermissionStatus(): Promise<PermissionStatus> {
  return 'unsupported';
}

export async function requestPermission(): Promise<PermissionStatus> {
  return 'unsupported';
}

export function openSystemSettings() {
  // no-op on web
}

export async function registerPushToken(): Promise<{ token: string | null; error: string | null }> {
  return { token: null, error: 'Push notifications are not supported on web.' };
}

export async function syncMedicationReminders(): Promise<void> {}

export async function presentOverdueReminder(): Promise<void> {}

export async function syncShiftAlert(): Promise<void> {}

export async function clearMedicationReminders(): Promise<void> {}

export async function clearShiftAlert(): Promise<void> {}
