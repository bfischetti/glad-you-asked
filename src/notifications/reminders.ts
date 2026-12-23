import * as Notifications from 'expo-notifications';

import { onFollowUpsChanged } from '@/db/followUpChanges';
import { getMeetup, type Meetup } from '@/db/meetups';
import {
  countOpenFollowUps,
  forgetReminders,
  listPendingBeforeReminders,
  storeReminder,
  type ReminderKind,
} from '@/db/reminders';
import { getNotificationTimings } from '@/db/settings';
import type { SqlDatabase } from '@/db/tx';
import { toLocalDate } from '@/domain/localDate';
import {
  afterNotification,
  beforeNotification,
  type NotificationContent,
} from '@/domain/notificationText';
import { afterNotificationTime, beforeNotificationTime } from '@/domain/notificationTiming';
import { t } from '@/i18n';
import { deviceFormatContext } from '@/i18n/device';
import { formatTime } from '@/i18n/format';

import { CHANNEL_ID, ensureChannel } from './channel';
import { askReminderPermissionOnce, getReminderPermission } from './permission';

export type ReminderOutcome = 'scheduled' | 'off' | 'failed';

/** The same id every time, so a notification can always be found and cancelled again. */
const osIdOf = (meetupId: string, kind: ReminderKind) => `${meetupId}:${kind}`;

let queue: Promise<unknown> = Promise.resolve();

/** One at a time: a tick right after a save must not mix with its cancelling and scheduling. */
function inTurn<R>(work: () => Promise<R>): Promise<R> {
  const run = queue.then(work);
  queue = run.catch(() => {});
  return run;
}

/** Called once, when the notebook opens. */
export function startReminders(db: SqlDatabase): void {
  // Also shown while the app is open; otherwise that reminder would be lost.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  onFollowUpsChanged((friendId) => {
    // The Note or tick is saved either way; at worst the reminder shows the old count.
    refreshBeforeNotificationsForFriend(db, friendId).catch(() => {});
  });
}

/**
 * After a Meetup is saved: asks for permission the first time, then schedules its before
 * and after notifications in place of any it had. Never throws: the Meetup is saved.
 */
export function scheduleReminders(db: SqlDatabase, meetupId: string): Promise<ReminderOutcome> {
  return inTurn(async (): Promise<ReminderOutcome> => {
    try {
      await cancelBoth(meetupId);
      await forgetReminders(db, meetupId);
      const allowed = await askReminderPermissionOnce(db);
      if (!allowed) return 'off';
      const meetup = await getMeetup(db, meetupId);
      if (!meetup) return 'failed';
      const timings = await getNotificationTimings(db);
      const { startsAt } = meetup;
      const before = beforeNotificationTime({ startsAt, timing: timings.before, now: new Date() });
      await ensureChannel();
      if (before) await schedule(db, meetup, 'before', before);
      const after = afterNotificationTime({ startsAt, timing: timings.after });
      await schedule(db, meetup, 'after', after);
      return 'scheduled';
    } catch {
      return 'failed';
    }
  });
}

/** After a Meetup is deleted. Its stored rows went with it. */
export function cancelReminders(meetupId: string): Promise<void> {
  return inTurn(() => cancelBoth(meetupId));
}

/**
 * Schedules the before notification of each upcoming Meetup this Friend attends again, at
 * the same time but with the current count of open Follow-ups. One that already fired is
 * left alone, and so is every after notification.
 */
export function refreshBeforeNotificationsForFriend(
  db: SqlDatabase,
  friendId: string,
): Promise<void> {
  return inTurn(async () => {
    const pending = await listPendingBeforeReminders(db, friendId, new Date());
    // Without permission there is nothing to show, and scheduling could fail after cancelling.
    if (pending.length === 0 || (await getReminderPermission(db)) !== 'on') return;
    for (const { meetupId, osId, firesAt } of pending) {
      const meetup = await getMeetup(db, meetupId);
      if (!meetup) continue;
      await Notifications.cancelScheduledNotificationAsync(osId);
      await schedule(db, meetup, 'before', firesAt);
    }
  });
}

async function cancelBoth(meetupId: string): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(osIdOf(meetupId, 'before'));
  await Notifications.cancelScheduledNotificationAsync(osIdOf(meetupId, 'after'));
}

async function schedule(
  db: SqlDatabase,
  meetup: Meetup,
  kind: ReminderKind,
  firesAt: Date,
): Promise<void> {
  const { body, data } = await contentFor(db, meetup, kind, firesAt);
  const osId = await Notifications.scheduleNotificationAsync({
    identifier: osIdOf(meetup.id, kind),
    // No title: the phone shows the app's name.
    content: { body, data: { ...data }, sound: true, threadIdentifier: meetup.id },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: firesAt,
      channelId: CHANNEL_ID,
    },
  });
  await storeReminder(db, { meetupId: meetup.id, kind, osId, firesAt });
}

/** Names, a time and a count. Never what the owner wrote: it shows on the lock screen. */
async function contentFor(
  db: SqlDatabase,
  { id, startsAt, friends }: Meetup,
  kind: ReminderKind,
  firesAt: Date,
): Promise<NotificationContent> {
  const names = friends.map(({ name }) => name);
  if (kind === 'after') return afterNotification({ meetupId: id, names }, t);
  return beforeNotification(
    {
      meetupId: id,
      names,
      time: formatTime(startsAt, deviceFormatContext()),
      startsTomorrow: toLocalDate(firesAt) !== toLocalDate(startsAt),
      openFollowUps: await countOpenFollowUps(db, id),
    },
    t,
  );
}
