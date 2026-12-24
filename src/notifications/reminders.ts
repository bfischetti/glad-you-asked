import * as Notifications from 'expo-notifications';
import { AppState, type NativeEventSubscription, Platform } from 'react-native';

import { onFollowUpsChanged } from '@/db/followUpChanges';
import type { MeetupsAfterDelete } from '@/db/friends';
import { getMeetup, listMeetupsFrom, type Meetup } from '@/db/meetups';
import {
  countOpenFollowUps,
  forgetReminders,
  listPendingReminders,
  listReminders,
  storeReminder,
  type ReminderKind,
  type StoredReminder,
} from '@/db/reminders';
import { getNotificationTimings, type NotificationTimings } from '@/db/settings';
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

/** Undefined for a notification that isn't about a Meetup. */
const meetupIdOf = (osId: string) => /^(.+):(?:before|after)$/.exec(osId)?.[1];

let queue: Promise<unknown> = Promise.resolve();

/** One at a time: a tick right after a save must not mix with its cancelling and scheduling. */
function inTurn<R>(work: () => Promise<R>): Promise<R> {
  const run = queue.then(work);
  queue = run.catch(() => {});
  return run;
}

let foreground: NativeEventSubscription | null = null;

/** Called when the notebook opens. */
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
  // Tried again the next time the app opens, so a failure needs no message.
  const catchUp = () => void reconcileReminders(db).catch(() => {});
  catchUp();
  foreground?.remove();
  foreground = AppState.addEventListener('change', (state) => {
    if (state === 'active') catchUp();
  });
}

/** No after notification comes later than this after the start, whatever the Settings. */
const LATEST_AFTER_MS = 48 * 60 * 60 * 1000;

/**
 * Makes the phone match the notebook, once notifications are allowed: Meetups planned while
 * they were off get theirs, and those still to come are scheduled again at the same time.
 * That brings back any the phone lost, and updates names and counts that changed meanwhile.
 * Any left from a Meetup that is gone are cancelled.
 */
export function reconcileReminders(db: SqlDatabase): Promise<void> {
  return inTurn(() => reconcile(db));
}

/**
 * After the notebook is restored from a Snapshot: replaces every Meetup notification with those
 * of the restored Meetups that are still to come. If there are any and the owner was never asked,
 * asks to allow notifications. If they are off, `reconcileReminders` catches up once they are on.
 */
export function notebookRestored(db: SqlDatabase): Promise<void> {
  return inTurn(async () => {
    // All of them: a Meetup in both notebooks may have had another time.
    for (const { identifier } of await Notifications.getAllScheduledNotificationsAsync()) {
      if (meetupIdOf(identifier) === undefined) continue;
      // One the phone refuses must not keep the rest.
      await Notifications.cancelScheduledNotificationAsync(identifier).catch(() => {});
    }
    if ((await listMeetupsFrom(db, new Date())).length > 0) await askReminderPermissionOnce(db);
    await reconcile(db);
  });
}

async function reconcile(db: SqlDatabase): Promise<void> {
  if ((await getReminderPermission(db)) !== 'on') return;
  const now = new Date();
  // Also those that started: their after notification can still be ahead.
  const recent = await listMeetupsFrom(db, new Date(now.getTime() - LATEST_AFTER_MS));
  const meetups = new Map(recent.map((meetup) => [meetup.id, meetup]));
  const settled = new Set<string>();
  await ensureChannel();

  for (const { identifier } of await Notifications.getAllScheduledNotificationsAsync()) {
    const meetupId = meetupIdOf(identifier);
    if (meetupId !== undefined && !meetups.has(meetupId)) {
      // One the phone refuses must not keep the rest; it is tried again the next time.
      await Notifications.cancelScheduledNotificationAsync(identifier).catch(() => {});
    }
  }

  for (const { meetupId, kind, firesAt } of await listReminders(db)) {
    const meetup = meetups.get(meetupId);
    if (!meetup) {
      await forgetReminders(db, meetupId);
      continue;
    }
    // One that fired, or was skipped, stays on record: without it, a change in Settings
    // could bring it up again.
    settled.add(osIdOf(meetupId, kind));
    if (firesAt > now) await schedule(db, meetup, kind, firesAt);
  }

  const timings = await getNotificationTimings(db);
  for (const meetup of recent) {
    const { before, after } = reminderTimes(meetup.startsAt, timings, now);
    if (!settled.has(osIdOf(meetup.id, 'before'))) await scheduleBefore(db, meetup, before, now);
    if (!settled.has(osIdOf(meetup.id, 'after')) && after > now) {
      await schedule(db, meetup, 'after', after);
    }
  }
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
      const now = new Date();
      const { before, after } = reminderTimes(meetup.startsAt, timings, now);
      await ensureChannel();
      await scheduleBefore(db, meetup, before, now);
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
  return refreshPending(db, friendId, ['before']);
}

/**
 * After a Friend is renamed: schedules both notifications of each of their upcoming Meetups
 * again, at the same times but with the new name. Those that already fired are left alone.
 */
export function refreshNotificationsForFriend(db: SqlDatabase, friendId: string): Promise<void> {
  return refreshPending(db, friendId, ['before', 'after']);
}

function refreshPending(
  db: SqlDatabase,
  friendId: string,
  kinds: readonly ReminderKind[],
): Promise<void> {
  return inTurn(async () => {
    const pending = await listPendingReminders(db, friendId, new Date());
    await scheduleAgain(
      db,
      pending.filter(({ kind }) => kinds.includes(kind)),
    );
  });
}

/**
 * After a Friend is deleted: cancels the notifications of Meetups that went with them, and
 * schedules those of the others again without them, at the same times.
 */
export function friendDeleted(
  db: SqlDatabase,
  { deletedMeetupIds, keptMeetupIds }: MeetupsAfterDelete,
): Promise<void> {
  return inTurn(async () => {
    for (const meetupId of deletedMeetupIds) {
      // One the phone refuses must not keep the rest; reconcileReminders tries it again.
      await cancelBoth(meetupId).catch(() => {});
    }
    const now = new Date();
    const kept = new Set(keptMeetupIds);
    const reminders = await listReminders(db);
    await scheduleAgain(
      db,
      reminders.filter(({ meetupId, firesAt }) => kept.has(meetupId) && firesAt > now),
    );
  });
}

/** At the same times, with the names and count of now. */
async function scheduleAgain(db: SqlDatabase, pending: readonly StoredReminder[]): Promise<void> {
  // While notifications are off, reconcileReminders catches up once they are on again.
  if (pending.length === 0 || (await getReminderPermission(db)) !== 'on') return;
  for (const { meetupId, kind, firesAt } of pending) {
    const meetup = await getMeetup(db, meetupId);
    if (meetup) await schedule(db, meetup, kind, firesAt);
  }
}

/** Dev builds only, for `app/dev/notify.tsx`: fires the earliest Meetup's notification soon. */
export function notifySoonForTesting(
  db: SqlDatabase,
  kind: ReminderKind,
  seconds: number,
): Promise<void> {
  return inTurn(async () => {
    const now = Date.now();
    const [meetup] = await listMeetupsFrom(db, new Date(now - LATEST_AFTER_MS));
    if (!meetup) throw new Error('Plan a Meetup first.');
    await ensureChannel();
    await schedule(db, meetup, kind, new Date(now + seconds * 1000));
  });
}

/**
 * Without a time it is too soon for one. That goes on record as if it had just fired, so a
 * later change in Settings doesn't bring it up.
 */
async function scheduleBefore(
  db: SqlDatabase,
  meetup: Meetup,
  before: Date | null,
  now: Date,
): Promise<void> {
  if (before) return schedule(db, meetup, 'before', before);
  const kind = 'before';
  await storeReminder(db, {
    meetupId: meetup.id,
    kind,
    osId: osIdOf(meetup.id, kind),
    firesAt: now,
  });
}

/** No before time when it has already passed. */
function reminderTimes(startsAt: Date, timings: NotificationTimings, now: Date) {
  return {
    before: beforeNotificationTime({ startsAt, timing: timings.before, now }),
    after: afterNotificationTime({ startsAt, timing: timings.after }),
  };
}

async function cancelBoth(meetupId: string): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(osIdOf(meetupId, 'before'));
  await Notifications.cancelScheduledNotificationAsync(osIdOf(meetupId, 'after'));
}

/**
 * Replaces the one with the same id. Not cancelled first: if scheduling failed after that,
 * there would be none at all.
 */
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
    content: {
      body,
      data: { ...data },
      sound: true,
      // Never two in one group on Android: tapping a stack there opens neither of them. Not
      // without a group either, or Android stacks them itself.
      threadIdentifier: Platform.OS === 'ios' ? meetup.id : osIdOf(meetup.id, kind),
    },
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
