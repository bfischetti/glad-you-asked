import * as Notifications from 'expo-notifications';

import { markNotificationPermissionAsked, wasNotificationPermissionAsked } from '@/db/settings';
import type { SqlDatabase } from '@/db/tx';

import { ensureChannels } from './channel';

/** `notAsked`: the owner hasn't been asked yet, so nothing is wrong. */
export type ReminderPermission = 'on' | 'off' | 'notAsked';

/**
 * Whether the phone lets the app show notifications. Android 13 and later report `denied`
 * before the owner was ever asked, so the notebook remembers whether they were.
 */
export async function getReminderPermission(db: SqlDatabase): Promise<ReminderPermission> {
  const { granted, canAskAgain, status } = await Notifications.getPermissionsAsync();
  if (granted) return 'on';
  if (status === 'undetermined') return 'notAsked';
  return canAskAgain && !(await wasNotificationPermissionAsked(db)) ? 'notAsked' : 'off';
}

/** Asks the first time only. Resolves to whether notifications are allowed. */
export async function askReminderPermissionOnce(db: SqlDatabase): Promise<boolean> {
  const permission = await getReminderPermission(db);
  if (permission !== 'notAsked') return permission === 'on';
  // Android 13 and later show the question only if the app has a channel.
  await ensureChannels();
  const { granted } = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowSound: true, allowBadge: false },
  });
  await markNotificationPermissionAsked(db);
  return granted;
}
