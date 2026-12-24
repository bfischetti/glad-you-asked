import * as Notifications from 'expo-notifications';

import { t } from '@/i18n';

export const CHANNEL_ID = 'meetups';

/** Creates the Android channel, or updates its texts. Does nothing on iOS. */
export async function ensureChannel(): Promise<void> {
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: t('notif.channelName'),
    description: t('notif.channelDescription'),
    // The plugin can't parse this export's file, but it's there.
    // eslint-disable-next-line import/namespace
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}
