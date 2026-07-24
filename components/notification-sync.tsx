import { useNotificationSync } from '@/hooks/use-notification-sync';
import { useNotificationPreferences } from '@/lib/notification-preferences';
import { usePatientContext } from '@/lib/patient-context';

// Headless bridge that drives local-notification scheduling from the user's
// preferences and the active patient's data. Mounted inside PatientProvider
// (so `patient`/`user` are guaranteed non-null) alongside the tab tree.
export function NotificationSync() {
  const { patient, user } = usePatientContext();
  const { medicationReminders, shiftAlerts, permission, loaded } = useNotificationPreferences();

  useNotificationSync({
    // Hold off until preferences have loaded so we don't schedule/clear
    // against the default-off state before the stored values arrive.
    patientId: loaded ? patient.id : null,
    userId: loaded ? user.id : null,
    medicationReminders,
    shiftAlerts,
    permission,
  });

  return null;
}
