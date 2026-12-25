import * as Notifications from 'expo-notifications';
import { AppState, type NativeEventSubscription, Platform } from 'react-native';

import { onFollowUpsChanged } from '@/db/followUpChanges';
import type { MeetupsAfterDelete } from '@/db/friends';
import { listActiveImportantDates, type FriendsImportantDate } from '@/db/importantDates';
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
import { dateReminder, dueToday, type DateReminder } from '@/domain/importantDate';
import { toLocalDate } from '@/domain/localDate';
import {
  afterNotification,
  beforeNotification,
  dateNotification,
  type NotificationContent,
} from '@/domain/notificationText';
import { afterNotificationTime, beforeNotificationTime } from '@/domain/notificationTiming';
import { t } from '@/i18n';
import { deviceFormatContext } from '@/i18n/device';
import { formatTime } from '@/i18n/format';

import { CHANNEL_ID, DATES_CHANNEL_ID, ensureChannels } from './channel';
import { askReminderPermissionOnce, getReminderPermission } from './permission';

export type ReminderOutcome = 'scheduled' | 'off' | 'failed';

/** The same id every time, so a notification can always be found and cancelled again. */
const osIdOf = (meetupId: string, kind: ReminderKind) => `${meetupId}:${kind}`;

/** Undefined for a notification that isn't about a Meetup. */
const meetupIdOf = (osId: string) => /^(.+):(?:before|after)$/.exec(osId)?.[1];

/** In the same way, for an Important date. */
const DATE_PREFIX = 'date:';
const dateOsIdOf = (dateId: string) => `${DATE_PREFIX}${dateId}`;
const isDateOsId = (osId: string) => osId.startsWith(DATE_PREFIX);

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
 * Any left from a Meetup that is gone are cancelled. Important dates get theirs in the same way.
 */
export function reconcileReminders(db: SqlDatabase): Promise<void> {
  return inTurn(() => reconcile(db));
}

/**
 * After the notebook is restored from a Snapshot: replaces every notification with those of the
 * restored Meetups that are still to come, and of the restored Important dates of Friends who
 * aren't Archived. If there are any and the owner was never asked, asks to allow notifications. If
 * they are off, `reconcileReminders` catches up once they are on.
 */
export function notebookRestored(db: SqlDatabase): Promise<void> {
  return inTurn(async () => {
    // All of them: a Meetup in both notebooks may have had another time.
    for (const { identifier } of await Notifications.getAllScheduledNotificationsAsync()) {
      if (meetupIdOf(identifier) === undefined && !isDateOsId(identifier)) continue;
      // One the phone refuses must not keep the rest.
      await Notifications.cancelScheduledNotificationAsync(identifier).catch(() => {});
    }
    const hasAny =
      (await listMeetupsFrom(db, new Date())).length > 0 ||
      (await listActiveImportantDates(db)).length > 0;
    if (hasAny) await askReminderPermissionOnce(db);
    await reconcile(db);
  });
}

async function reconcile(db: SqlDatabase): Promise<void> {
  try {
    await reconcileMeetups(db);
  } finally {
    await syncDates(db);
  }
}

async function reconcileMeetups(db: SqlDatabase): Promise<void> {
  if ((await getReminderPermission(db)) !== 'on') return;
  const now = new Date();
  // Also those that started: their after notification can still be ahead.
  const recent = await listMeetupsFrom(db, new Date(now.getTime() - LATEST_AFTER_MS));
  const meetups = new Map(recent.map((meetup) => [meetup.id, meetup]));
  const settled = new Set<string>();
  await ensureChannels();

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
      await ensureChannels();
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
  return inTurn(() => refreshPending(db, friendId, ['before']));
}

/**
 * After a Friend is renamed: schedules both notifications of each of their upcoming Meetups
 * again, at the same times but with the new name. Those that already fired are left alone. Their
 * Important dates' reminders get the new name too.
 */
export function refreshNotificationsForFriend(db: SqlDatabase, friendId: string): Promise<void> {
  return inTurn(async () => {
    try {
      await refreshPending(db, friendId, ['before', 'after']);
    } finally {
      await syncDates(db);
    }
  });
}

async function refreshPending(
  db: SqlDatabase,
  friendId: string,
  kinds: readonly ReminderKind[],
): Promise<void> {
  const pending = await listPendingReminders(db, friendId, new Date());
  await scheduleAgain(
    db,
    pending.filter(({ kind }) => kinds.includes(kind)),
  );
}

/**
 * After a Friend is deleted: cancels the notifications of Meetups that went with them, and
 * schedules those of the others again without them, at the same times. Their Important dates'
 * reminders are cancelled.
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
    try {
      await scheduleAgain(
        db,
        reminders.filter(({ meetupId, firesAt }) => kept.has(meetupId) && firesAt > now),
      );
    } finally {
      await syncDates(db);
    }
  });
}

/**
 * After an Important date is saved: asks for permission the first time, then schedules its
 * reminder in place of any it had. Those of an Archived friend have none, so there is nothing to
 * ask or to report. Never throws: the date is saved.
 */
export function scheduleDateReminder(db: SqlDatabase, dateId: string): Promise<ReminderOutcome> {
  return inTurn(async (): Promise<ReminderOutcome> => {
    try {
      const isActive = (await listActiveImportantDates(db)).some(({ id }) => id === dateId);
      const allowed = !isActive || (await askReminderPermissionOnce(db));
      const refused = await syncDates(db);
      if (!allowed) return 'off';
      return refused.has(dateId) ? 'failed' : 'scheduled';
    } catch {
      return 'failed';
    }
  });
}

/** After an Important date is deleted, or a Friend is archived: cancels what no longer applies. */
export function refreshDateReminders(db: SqlDatabase): Promise<void> {
  return inTurn(async () => void (await syncDates(db)));
}

/**
 * After a Friend is unarchived: brings the reminders of their Important dates back. If they have
 * any and the owner was never asked, asks to allow notifications.
 */
export function friendUnarchived(db: SqlDatabase, friendId: string): Promise<void> {
  return inTurn(async () => {
    const dates = await listActiveImportantDates(db);
    if (dates.some(({ friend }) => friend.id === friendId)) await askReminderPermissionOnce(db);
    await syncDates(db);
  });
}

/** iOS keeps this many scheduled notifications for an app, and drops the rest. */
const IOS_MAX_SCHEDULED = 64;
/** Left free for Meetups planned before the app is next opened. */
const SPARE_FOR_MEETUPS = 10;

/**
 * Makes the phone's reminders of Important dates those of the notebook: one for each date of a
 * Friend who isn't Archived. Their ids and content follow from the notebook, so unlike a Meetup's
 * they need no record. On iPhone, only as many of the soonest as there is room for next to the
 * Meetups; the others follow as the app is opened over the year.
 * Resolves to the dates the phone refused.
 */
async function syncDates(db: SqlDatabase): Promise<ReadonlySet<string>> {
  const now = new Date();
  const requests = await Notifications.getAllScheduledNotificationsAsync();
  const triggers = new Map(requests.map(({ identifier, trigger }) => [identifier, trigger]));
  const scheduled = [...triggers.keys()];
  const others = scheduled.filter((osId) => !isDateOsId(osId)).length;
  const room =
    Platform.OS === 'ios' ? Math.max(0, IOS_MAX_SCHEDULED - SPARE_FOR_MEETUPS - others) : Infinity;
  const wanted = (await listActiveImportantDates(db))
    .map((date) => ({ date, reminder: dateReminder(date, now) }))
    .sort((a, b) => a.reminder.firesAt.getTime() - b.reminder.firesAt.getTime())
    .slice(0, room);

  // Also while notifications are off, or they would come once those are on again.
  const wantedIds = new Set(wanted.map(({ date }) => dateOsIdOf(date.id)));
  for (const osId of scheduled) {
    if (!isDateOsId(osId) || wantedIds.has(osId)) continue;
    // One the phone refuses must not keep the rest; it is tried again the next time.
    await Notifications.cancelScheduledNotificationAsync(osId).catch(() => {});
  }

  const refused = new Set<string>();
  if (wanted.length === 0 || (await getReminderPermission(db)) !== 'on') return refused;
  await ensureChannels();
  for (const { date, reminder } of wanted) {
    // Android can be late: setting next year's now would replace the one it has yet to show. If it
    // was shown, a yearly one has moved on by itself. A new name in it waits until tomorrow.
    const due = dueToday(date, now);
    if (due && isSetFor(triggers.get(dateOsIdOf(date.id)), due)) continue;
    await scheduleDate(date, triggerFor(reminder)).catch(() => refused.add(date.id));
  }
  return refused;
}

function triggerFor(reminder: DateReminder): Notifications.SchedulableNotificationTriggerInput {
  if (!reminder.repeats) return dateTrigger(reminder.firesAt, DATES_CHANNEL_ID);
  return {
    type: Notifications.SchedulableTriggerInputTypes.YEARLY,
    // Expo counts months from 0.
    month: reminder.month - 1,
    day: reminder.day,
    hour: reminder.firesAt.getHours(),
    minute: reminder.firesAt.getMinutes(),
    channelId: DATES_CHANNEL_ID,
  };
}

/**
 * Whether what Android has scheduled is this reminder. iOS describes its own differently, and is
 * on time, so there it never is.
 */
function isSetFor(
  trigger: Notifications.NotificationTrigger | undefined,
  reminder: DateReminder,
): boolean {
  if (!trigger || !('type' in trigger)) return false;
  return reminder.repeats
    ? trigger.type === 'yearly' &&
        trigger.month === reminder.month - 1 &&
        trigger.day === reminder.day
    : trigger.type === 'date' && 'value' in trigger && trigger.value === reminder.firesAt.getTime();
}

const dateTrigger = (date: Date, channelId: string) =>
  ({ type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId }) as const;

/** Replaces the one with the same id. */
async function scheduleDate(
  { id, kind, friend }: FriendsImportantDate,
  trigger: Notifications.SchedulableNotificationTriggerInput,
): Promise<void> {
  const { body, data } = dateNotification({ friendId: friend.id, name: friend.name, kind }, t);
  const identifier = dateOsIdOf(id);
  await Notifications.scheduleNotificationAsync({
    identifier,
    // Each in a group of its own, as for Meetups: never merged.
    content: { body, data: { ...data }, sound: true, threadIdentifier: identifier },
    trigger,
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

/**
 * Dev builds only, for `app/dev/notify.tsx`: fires the notification of the earliest Meetup, or of
 * the next Important date, soon.
 */
export function notifySoonForTesting(
  db: SqlDatabase,
  kind: ReminderKind | 'date',
  seconds: number,
): Promise<void> {
  return inTurn(async () => {
    const now = Date.now();
    if (kind === 'date') {
      const firesAt = (date: FriendsImportantDate) => +dateReminder(date, new Date(now)).firesAt;
      const [date] = (await listActiveImportantDates(db)).sort((a, b) => firesAt(a) - firesAt(b));
      if (!date) throw new Error('Add an Important date first.');
      await ensureChannels();
      await scheduleDate(date, dateTrigger(new Date(now + seconds * 1000), DATES_CHANNEL_ID));
      return;
    }
    const [meetup] = await listMeetupsFrom(db, new Date(now - LATEST_AFTER_MS));
    if (!meetup) throw new Error('Plan a Meetup first.');
    await ensureChannels();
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
    trigger: dateTrigger(firesAt, CHANNEL_ID),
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
