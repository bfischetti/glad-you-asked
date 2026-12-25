import * as Notifications from 'expo-notifications';

import { t } from '@/i18n';

export const CHANNEL_ID = 'meetups';
export const DATES_CHANNEL_ID = 'important-dates';

/**
 * Creates the Android channels, or updates their texts. Two, so that either kind can be turned off
 * alone. Does nothing on iOS.
 */
export async function ensureChannels(): Promise<void> {
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: t('notif.channelName'),
    description: t('notif.channelDescription'),
    // The plugin can't parse this export's file, but it's there.
    // eslint-disable-next-line import/namespace
    importance: Notifications.AndroidImportance.DEFAULT,
  });
  await Notifications.setNotificationChannelAsync(DATES_CHANNEL_ID, {
    name: t('notif.datesChannelName'),
    description: t('notif.datesChannelDescription'),
    // eslint-disable-next-line import/namespace
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}
