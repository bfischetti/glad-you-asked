import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';

import { getNotificationTimings, type NotificationTimings } from '@/db/settings';
import { deviceFormatContext } from '@/i18n/device';
import { reminderPreview } from '@/i18n/labels';
import { useReminderPermission } from '@/notifications/useReminderPermission';
import { ReminderNote } from '@/ui/ReminderNote';

/** When a Meetup's notifications will come, or that they are off. */
export function ReminderPreview({ startsAt, now }: { startsAt: Date; now: Date }) {
  const db = useSQLiteContext();
  const permission = useReminderPermission();
  const [timings, setTimings] = useState<NotificationTimings | null>(null);
  useEffect(() => {
    // Only a preview: without the timings the form still works.
    getNotificationTimings(db).then(setTimings, () => {});
  }, [db]);

  if (permission === null || timings === null) return null;
  return (
    <ReminderNote
      off={permission === 'off'}
      text={reminderPreview({ startsAt, timings, now }, deviceFormatContext())}
    />
  );
}
