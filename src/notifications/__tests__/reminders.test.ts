/** @jest-environment node */
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { initDatabase } from '@/db';
import { listBriefNotes, setBulletDone } from '@/db/brief';
import type { RepoDeps } from '@/db/deps';
import { onFollowUpsChanged } from '@/db/followUpChanges';
import {
  addFriend,
  archiveFriend,
  deleteFriend,
  renameFriend,
  unarchiveFriend,
} from '@/db/friends';
import { addImportantDate, removeImportantDate, updateImportantDate } from '@/db/importantDates';
import { createMeetup, deleteMeetup, updateMeetup } from '@/db/meetups';
import { exportNotebook, restoreNotebook } from '@/db/notebook';
import { saveStandaloneNote } from '@/db/notes';
import { setNotificationTiming } from '@/db/settings';
import { openTestDatabase } from '@/db/testing/node-sqlite';

import { getReminderPermission } from '../permission';
import {
  cancelReminders,
  friendDeleted,
  friendUnarchived,
  notebookRestored,
  notifySoonForTesting,
  reconcileReminders,
  refreshDateReminders,
  refreshBeforeNotificationsForFriend,
  refreshNotificationsForFriend,
  scheduleDateReminder,
  scheduleReminders,
  startReminders,
} from '../reminders';

interface Scheduled {
  body: string;
  at: Date;
  yearly?: true;
}
interface YearlyOnPhone {
  month: number;
  day: number;
  hour: number;
  minute: number;
}
/** When the phone would show it next, and then every year. */
const mockNextYearly = ({ month, day, hour, minute }: YearlyOnPhone) => {
  const now = new Date();
  const thisYear = new Date(now.getFullYear(), month, day, hour, minute);
  return thisYear > now ? thisYear : new Date(now.getFullYear() + 1, month, day, hour, minute);
};
/** The phone: what it would show, by notification id. */
const mockPhone = {
  scheduled: new Map<string, Scheduled>(),
  /** As Android gives them back: what was asked for, with a date as a number. */
  triggers: new Map<string, unknown>(),
  permission: { granted: true, canAskAgain: true, status: 'granted' },
};

jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 5 },
  SchedulableTriggerInputTypes: { DATE: 'date', YEARLY: 'yearly' },
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(async () => null),
  getPermissionsAsync: jest.fn(async () => mockPhone.permission),
  requestPermissionsAsync: jest.fn(async () => mockPhone.permission),
  scheduleNotificationAsync: jest.fn(
    async (request: {
      identifier: string;
      content: { body: string };
      trigger: { type: string; date: Date } | ({ type: 'yearly' } & YearlyOnPhone);
    }) => {
      const { identifier, content, trigger } = request;
      const at = 'date' in trigger ? trigger.date : mockNextYearly(trigger);
      mockPhone.triggers.set(
        identifier,
        'date' in trigger ? { type: 'date', value: trigger.date.getTime() } : trigger,
      );
      mockPhone.scheduled.set(identifier, {
        body: content.body,
        at,
        ...('date' in trigger ? {} : { yearly: true }),
      });
      return identifier;
    },
  ),
  getAllScheduledNotificationsAsync: jest.fn(async () =>
    [...mockPhone.scheduled.keys()].map((identifier) => ({
      identifier,
      trigger: mockPhone.triggers.get(identifier) ?? null,
    })),
  ),
  cancelScheduledNotificationAsync: jest.fn(async (id: string) => {
    mockPhone.scheduled.delete(id);
  }),
}));
const mockForeground = { listeners: new Set<(state: string) => void>() };
jest.mock('react-native/Libraries/AppState/AppState', () => ({
  __esModule: true,
  default: {
    addEventListener: (_: string, listener: (state: string) => void) => {
      mockForeground.listeners.add(listener);
      return { remove: () => mockForeground.listeners.delete(listener) };
    },
  },
}));
jest.mock('@/i18n/device', () => ({
  deviceFormatContext: () => ({ locale: 'en-GB', uses24hourClock: true }),
}));

const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute);
const on = { granted: true, canAskAgain: true, status: 'granted' };
/** Android 13 and later say `denied` even before the owner was asked. */
const neverAsked = { granted: false, canAskAgain: true, status: 'denied' };
const denied = { granted: false, canAskAgain: false, status: 'denied' };

async function notebook() {
  const { db, raw } = openTestDatabase();
  await initDatabase(db);
  let n = 0;
  const deps: RepoDeps = { now: () => new Date(), newId: () => `id-${++n}` };
  const ana = (await addFriend(db, 'Ana', deps)).id;
  const ben = (await addFriend(db, 'Ben', deps)).id;
  const plan = (startsAt: Date, ...friendIds: string[]) =>
    createMeetup(db, { startsAt, place: 'Secret bar', friendIds }, deps);
  const write = (friendId: string, ...bullets: string[]) =>
    saveStandaloneNote(db, { friendId, spokeOn: '2026-12-20', bullets }, deps);
  const rows = () =>
    raw
      .prepare(
        'SELECT meetup_id, kind, fires_at FROM scheduled_notification ORDER BY kind, fires_at',
      )
      .all();
  return { db, deps, ana, ben, plan, write, rows };
}

const phone = () => Object.fromEntries(mockPhone.scheduled);
/** Lets work that a repository started, but nobody awaits, finish. */
const settle = async () => {
  for (let i = 0; i < 50; i++) await Promise.resolve();
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({
    now: at(23, 15),
    doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'],
  });
  mockPhone.scheduled.clear();
  mockPhone.permission = on;
  // Otherwise the last test's notebook still hears about changes.
  onFollowUpsChanged(null);
});
afterEach(() => jest.useRealTimers());

describe('scheduleReminders', () => {
  it('schedules both notifications, with names, time and count, and stores them', async () => {
    const { db, ana, ben, plan, write, rows } = await notebook();
    await write(ana, 'Rome? #followup', 'IVF #followup #sensitive', 'Moving #situation');
    await write(ben, 'Job #followup');
    const id = await plan(at(28, 20), ana, ben);
    expect(await scheduleReminders(db, id)).toBe('scheduled');
    expect(phone()).toEqual({
      [`${id}:before`]: { body: 'Seeing Ana and Ben at 20:00, 3 follow-ups', at: at(28, 18) },
      [`${id}:after`]: { body: 'What do you remember about Ana and Ben?', at: at(28, 23) },
    });
    expect(rows()).toEqual([
      { meetup_id: id, kind: 'after', fires_at: at(28, 23).toISOString() },
      { meetup_id: id, kind: 'before', fires_at: at(28, 18).toISOString() },
    ]);
  });

  it('never gives the phone what the owner wrote, nor the place', async () => {
    const { db, ana, plan, write } = await notebook();
    await write(ana, 'IVF results #followup #sensitive');
    await scheduleReminders(db, await plan(at(28, 20), ana));
    const sent = JSON.stringify(jest.mocked(Notifications.scheduleNotificationAsync).mock.calls);
    expect(sent).not.toMatch(/IVF|results|Secret/);
  });

  it.each(['ios', 'android'] as const)(
    'stacks those of a Meetup on iPhone only: %s',
    async (os) => {
      const platform = jest.replaceProperty(Platform, 'OS', os);
      const { db, ana, ben, plan } = await notebook();
      const first = await plan(at(24, 19), ana);
      const second = await plan(at(25, 19), ben);
      await scheduleReminders(db, first);
      await scheduleReminders(db, second);
      platform.restore();
      const threads = jest
        .mocked(Notifications.scheduleNotificationAsync)
        .mock.calls.map(([{ content }]) => content.threadIdentifier);
      if (os === 'ios') expect(threads).toEqual([first, first, second, second]);
      else {
        // Each has one: Android stacks those without.
        expect(threads).not.toContain(undefined);
        expect(new Set(threads).size).toBe(4);
      }
    },
  );

  it('uses the timings from Settings', async () => {
    const { db, ana, plan } = await notebook();
    await setNotificationTiming(db, 'before', '1h');
    await setNotificationTiming(db, 'after', 'nextMorning');
    const id = await plan(at(28, 20), ana);
    await scheduleReminders(db, id);
    expect(phone()[`${id}:before`]?.at).toEqual(at(28, 19));
    expect(phone()[`${id}:after`]?.at).toEqual(at(29, 9));
  });

  it('skips the before notification when its time has passed', async () => {
    const { db, ana, plan, rows } = await notebook();
    const id = await plan(at(23, 16), ana);
    expect(await scheduleReminders(db, id)).toBe('scheduled');
    expect(Object.keys(phone())).toEqual([`${id}:after`]);
    // The skipped one is on record too, so it isn't taken for missing later.
    expect(rows()).toHaveLength(2);
  });

  it('replaces both when the Meetup was edited', async () => {
    const { db, deps, ana, ben, plan, rows } = await notebook();
    const id = await plan(at(28, 20), ana);
    await scheduleReminders(db, id);
    await updateMeetup(db, id, { startsAt: at(30, 21), place: null, friendIds: [ana, ben] }, deps);
    await scheduleReminders(db, id);
    expect(phone()).toEqual({
      [`${id}:before`]: {
        body: 'Seeing Ana and Ben at 21:00 · nothing to follow up',
        at: at(30, 19),
      },
      [`${id}:after`]: { body: 'What do you remember about Ana and Ben?', at: at(31, 9) },
    });
    expect(rows()).toHaveLength(2);
  });

  it('leaves no old before notification when the Meetup moved to soon', async () => {
    const { db, deps, ana, plan } = await notebook();
    const id = await plan(at(28, 20), ana);
    await scheduleReminders(db, id);
    await updateMeetup(db, id, { startsAt: at(23, 16), place: null, friendIds: [ana] }, deps);
    await scheduleReminders(db, id);
    expect(Object.keys(phone())).toEqual([`${id}:after`]);
  });

  it('says so when the phone refuses, without throwing', async () => {
    const { db, ana, plan } = await notebook();
    jest.mocked(Notifications.scheduleNotificationAsync).mockRejectedValueOnce(new Error('no'));
    expect(await scheduleReminders(db, await plan(at(28, 20), ana))).toBe('failed');
  });
});

describe('permission', () => {
  it('is asked for with the first Meetup only, even where never asked reads as denied', async () => {
    const { db, ana, plan } = await notebook();
    mockPhone.permission = neverAsked;
    expect(await getReminderPermission(db)).toBe('notAsked');
    expect(await scheduleReminders(db, await plan(at(28, 20), ana))).toBe('off');
    expect(await scheduleReminders(db, await plan(at(29, 20), ana))).toBe('off');
    expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(phone()).toEqual({});
    expect(await getReminderPermission(db)).toBe('off');
  });

  it('schedules at once when the owner agrees', async () => {
    const { db, ana, plan } = await notebook();
    mockPhone.permission = neverAsked;
    jest.mocked(Notifications.requestPermissionsAsync).mockImplementationOnce(async () => {
      mockPhone.permission = on;
      return on as never;
    });
    expect(await scheduleReminders(db, await plan(at(28, 20), ana))).toBe('scheduled');
    expect(Object.keys(phone())).toHaveLength(2);
    expect(Notifications.setNotificationChannelAsync).toHaveBeenCalled();
  });

  it('is off when turned off in the phone’s settings, and then not asked for', async () => {
    const { db, ana, plan } = await notebook();
    mockPhone.permission = denied;
    expect(await scheduleReminders(db, await plan(at(28, 20), ana))).toBe('off');
    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  });
});

describe('when Follow-ups change', () => {
  async function planned() {
    const book = await notebook();
    startReminders(book.db);
    const id = await book.plan(at(28, 20), book.ana, book.ben);
    await scheduleReminders(book.db, id);
    jest.mocked(Notifications.scheduleNotificationAsync).mockClear();
    jest.mocked(Notifications.cancelScheduledNotificationAsync).mockClear();
    return { ...book, id, before: () => phone()[`${id}:before`] };
  }

  it('counts again after a Note is saved, and after ticking and unticking', async () => {
    const { db, ben, write, before, id } = await planned();
    expect(before()?.body).toMatch(/nothing to follow up$/);
    await write(ben, 'Job #followup', 'Flat #followup');
    await settle();
    expect(before()?.body).toMatch(/, 2 follow-ups$/);

    const bullet = (await listBriefNotes(db, ben))[0]!.bullets[0]!;
    await setBulletDone(db, bullet.id, new Date());
    await settle();
    expect(before()?.body).toMatch(/, 1 follow-up$/);
    await setBulletDone(db, bullet.id, null);
    await settle();
    expect(before()?.body).toMatch(/, 2 follow-ups$/);

    // Only ever the before notification.
    const touched = [
      ...jest.mocked(Notifications.scheduleNotificationAsync).mock.calls.map(([r]) => r.identifier),
      ...jest.mocked(Notifications.cancelScheduledNotificationAsync).mock.calls.map(([x]) => x),
    ];
    expect(new Set(touched)).toEqual(new Set([`${id}:before`]));
  });

  it('keeps the original time even if the Settings changed since', async () => {
    const { db, ana, write, before } = await planned();
    await setNotificationTiming(db, 'before', '1h');
    await write(ana, 'Rome #followup');
    await settle();
    expect(before()).toEqual({ body: 'Seeing Ana and Ben at 20:00, 1 follow-up', at: at(28, 18) });
  });

  it('covers every upcoming Meetup of that Friend and no one else’s', async () => {
    const { db, ana, ben, plan, before } = await planned();
    const anas = await plan(at(29, 20), ana);
    const bens = await plan(at(29, 21), ben);
    await scheduleReminders(db, anas);
    await scheduleReminders(db, bens);
    jest.mocked(Notifications.scheduleNotificationAsync).mockClear();
    await refreshBeforeNotificationsForFriend(db, ana);
    expect(before()).toBeDefined();
    expect(
      jest.mocked(Notifications.scheduleNotificationAsync).mock.calls.map(([r]) => r.identifier),
    ).toEqual([expect.stringMatching(/:before$/), `${anas}:before`]);
  });

  it('leaves a before notification that already fired alone', async () => {
    const { db, ana } = await planned();
    jest.setSystemTime(at(28, 18, 30));
    await refreshBeforeNotificationsForFriend(db, ana);
    expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it('cancels nothing while notifications are off', async () => {
    const { db, ana } = await planned();
    mockPhone.permission = denied;
    await refreshBeforeNotificationsForFriend(db, ana);
    expect(Notifications.cancelScheduledNotificationAsync).not.toHaveBeenCalled();
  });

  it('still saves the Note when the phone refuses, and keeps the old notification', async () => {
    const { ana, write, before } = await planned();
    const old = before();
    jest.mocked(Notifications.scheduleNotificationAsync).mockRejectedValueOnce(new Error('no'));
    expect(await write(ana, 'Rome #followup')).toEqual(expect.any(String));
    await settle();
    expect(before()).toEqual(old);
  });

  it('counts a tick made while the Meetup is still being scheduled', async () => {
    const { db, ana, id, write, before } = await planned();
    await write(ana, 'Rome #followup', 'Job #followup');
    await settle();
    const bullet = (await listBriefNotes(db, ana))[0]!.bullets[0]!;
    // Hold the save halfway: its text, with the old count, is on its way to the phone.
    const send = jest.mocked(Notifications.scheduleNotificationAsync).getMockImplementation()!;
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    jest.mocked(Notifications.scheduleNotificationAsync).mockImplementationOnce(async (request) => {
      await held;
      return send(request);
    });
    const saving = scheduleReminders(db, id);
    await settle();
    await setBulletDone(db, bullet.id, new Date());
    await settle();
    release();
    await saving;
    await settle();
    expect(before()?.body).toMatch(/, 1 follow-up$/);
  });
});

describe('when a Friend is renamed', () => {
  it('puts the new name in both notifications of their upcoming Meetups, at the same times', async () => {
    const { db, ana, ben, plan, write, rows } = await notebook();
    await write(ana, 'Rome #followup');
    const both = await plan(at(28, 20), ana, ben);
    const bens = await plan(at(29, 20), ben);
    await scheduleReminders(db, both);
    await scheduleReminders(db, bens);
    const [before, stored] = [phone(), rows()];
    await setNotificationTiming(db, 'before', '1h');
    await setNotificationTiming(db, 'after', '1h');
    await renameFriend(db, ana, 'Anna');
    await refreshNotificationsForFriend(db, ana);
    expect(phone()).toEqual({
      ...before,
      [`${both}:before`]: { body: 'Seeing Anna and Ben at 20:00, 1 follow-up', at: at(28, 18) },
      [`${both}:after`]: { body: 'What do you remember about Anna and Ben?', at: at(28, 23) },
    });
    expect(rows()).toEqual(stored);
  });

  it('leaves the before notification alone once it fired, during the Meetup too', async () => {
    const { db, ana, plan } = await notebook();
    const id = await plan(at(28, 20), ana);
    await scheduleReminders(db, id);
    jest.setSystemTime(at(28, 21));
    mockPhone.scheduled.delete(`${id}:before`);
    await renameFriend(db, ana, 'Anna');
    await refreshNotificationsForFriend(db, ana);
    expect(phone()).toEqual({
      [`${id}:after`]: { body: 'What do you remember about Anna?', at: at(28, 23) },
    });
  });

  it('catches up on both when the app opens, if it could not be done at once', async () => {
    const { db, ana, plan } = await notebook();
    const id = await plan(at(28, 20), ana);
    await scheduleReminders(db, id);
    mockPhone.permission = denied;
    await renameFriend(db, ana, 'Anna');
    await refreshNotificationsForFriend(db, ana);
    expect(phone()[`${id}:after`]?.body).toBe('What do you remember about Ana?');
    mockPhone.permission = on;
    await reconcileReminders(db);
    expect(phone()[`${id}:before`]?.body).toMatch(/^Seeing Anna at/);
    expect(phone()[`${id}:after`]?.body).toBe('What do you remember about Anna?');
  });
});

describe('when a Friend is deleted', () => {
  async function planned() {
    const book = await notebook();
    const { db, ana, ben, plan, write } = book;
    await write(ana, 'Rome #followup');
    await write(ben, 'Job #followup');
    const alone = await plan(at(28, 20), ana);
    const both = await plan(at(29, 20), ana, ben);
    const bens = await plan(at(30, 20), ben);
    for (const id of [alone, both, bens]) await scheduleReminders(db, id);
    return { ...book, alone, both, bens };
  }

  it('cancels for Meetups left with no one, and takes them out of the others', async () => {
    const { db, ana, alone, both, rows } = await planned();
    const before = phone();
    await setNotificationTiming(db, 'before', '1h');
    await friendDeleted(db, await deleteFriend(db, ana));
    const { [`${alone}:before`]: _b, [`${alone}:after`]: _a, ...others } = before;
    expect(phone()).toEqual({
      ...others,
      [`${both}:before`]: { body: 'Seeing Ben at 20:00, 1 follow-up', at: at(29, 18) },
      [`${both}:after`]: { body: 'What do you remember about Ben?', at: at(29, 23) },
    });
    expect(rows()).toHaveLength(4);
    expect(JSON.stringify(phone())).not.toContain('Ana');
  });

  it('cancels even while notifications are off', async () => {
    const { db, ana, alone } = await planned();
    mockPhone.permission = denied;
    await friendDeleted(db, await deleteFriend(db, ana));
    expect(Object.keys(phone()).filter((id) => id.startsWith(alone))).toEqual([]);
  });

  it('goes on when the phone refuses one, and catches up when the app opens', async () => {
    const { db, ana, alone, both } = await planned();
    jest
      .mocked(Notifications.cancelScheduledNotificationAsync)
      .mockRejectedValueOnce(new Error('no'));
    await friendDeleted(db, await deleteFriend(db, ana));
    expect(phone()[`${both}:after`]?.body).toBe('What do you remember about Ben?');
    expect(Object.keys(phone())).toContain(`${alone}:before`);
    await reconcileReminders(db);
    expect(JSON.stringify(phone())).not.toContain('Ana');
    expect(Object.keys(phone())).toHaveLength(4);
  });
});

describe('reconcileReminders', () => {
  it('gives Meetups planned while notifications were off theirs, on return to the app', async () => {
    const { db, ana, plan, rows } = await notebook();
    mockPhone.permission = denied;
    startReminders(db);
    const later = await plan(at(28, 20), ana);
    const soon = await plan(at(23, 16), ana);
    await scheduleReminders(db, later);
    await scheduleReminders(db, soon);
    await reconcileReminders(db);
    expect(phone()).toEqual({});

    mockPhone.permission = on;
    mockForeground.listeners.forEach((listener) => listener('background'));
    await settle();
    expect(phone()).toEqual({});
    mockForeground.listeners.forEach((listener) => listener('active'));
    await reconcileReminders(db);
    expect(Object.keys(phone()).sort()).toEqual(
      [`${later}:before`, `${later}:after`, `${soon}:after`].sort(),
    );
    expect(rows()).toHaveLength(4);
  });

  it('runs when the notebook opens, and listens once however often it does', async () => {
    const { db, ana, plan } = await notebook();
    await plan(at(28, 20), ana);
    startReminders(db);
    startReminders(db);
    await reconcileReminders(db);
    expect(Object.keys(phone())).toHaveLength(2);
    expect(mockForeground.listeners.size).toBe(1);
  });

  it('changes nothing when all is in place', async () => {
    const { db, ana, plan, rows } = await notebook();
    await scheduleReminders(db, await plan(at(28, 20), ana));
    const [before, stored] = [phone(), rows()];
    await setNotificationTiming(db, 'before', '1h');
    await setNotificationTiming(db, 'after', '1h');
    await reconcileReminders(db);
    expect(phone()).toEqual(before);
    expect(rows()).toEqual(stored);
  });

  it('brings the count up to date after a Note was saved while they were off', async () => {
    const { db, ana, plan, write } = await notebook();
    startReminders(db);
    const id = await plan(at(28, 20), ana);
    await scheduleReminders(db, id);
    mockPhone.permission = denied;
    await write(ana, 'Rome #followup');
    await settle();
    expect(phone()[`${id}:before`]?.body).toMatch(/nothing to follow up$/);
    mockPhone.permission = on;
    await reconcileReminders(db);
    expect(phone()[`${id}:before`]).toEqual({
      body: 'Seeing Ana at 20:00, 1 follow-up',
      at: at(28, 18),
    });
  });

  it('still prompts for a Note when they are turned on during the Meetup', async () => {
    const { db, ana, plan } = await notebook();
    const id = await plan(at(28, 20), ana);
    jest.setSystemTime(at(28, 21));
    await reconcileReminders(db);
    expect(Object.keys(phone())).toEqual([`${id}:after`]);
  });

  it('never repeats an after notification that fired, even if the Settings changed', async () => {
    const { db, ana, plan } = await notebook();
    const id = await plan(at(28, 20), ana);
    await scheduleReminders(db, id);
    jest.setSystemTime(at(28, 23, 30));
    mockPhone.scheduled.clear();
    await setNotificationTiming(db, 'after', 'nextMorning');
    await reconcileReminders(db);
    expect(phone()).toEqual({});
  });

  it('does not bring up one skipped as too soon after a change in Settings', async () => {
    const { db, ana, plan } = await notebook();
    const id = await plan(at(23, 16, 30), ana);
    await scheduleReminders(db, id);
    await setNotificationTiming(db, 'before', '1h');
    await reconcileReminders(db);
    expect(Object.keys(phone())).toEqual([`${id}:after`]);
  });

  it('schedules again, at the original time, what the phone lost', async () => {
    const { db, ana, plan, rows } = await notebook();
    const id = await plan(at(28, 20), ana);
    await scheduleReminders(db, id);
    const [before, stored] = [phone(), rows()];
    await setNotificationTiming(db, 'before', '1h');
    mockPhone.scheduled.clear();
    await reconcileReminders(db);
    expect(phone()).toEqual(before);
    expect(rows()).toEqual(stored);
  });

  it('never repeats a before notification that fired, even if the Settings changed', async () => {
    const { db, ana, plan } = await notebook();
    const id = await plan(at(28, 20), ana);
    await scheduleReminders(db, id);
    jest.setSystemTime(at(28, 18, 30));
    mockPhone.scheduled.delete(`${id}:before`);
    await setNotificationTiming(db, 'before', '1h');
    await reconcileReminders(db);
    expect(Object.keys(phone())).toEqual([`${id}:after`]);
  });

  it('cancels what is still scheduled for a Meetup that is gone, and nothing else', async () => {
    const { db, ana, plan } = await notebook();
    const id = await plan(at(28, 20), ana);
    await scheduleReminders(db, id);
    await deleteMeetup(db, id);
    mockPhone.scheduled.set('something-else', { body: 'Backup', at: at(28, 20) });
    await reconcileReminders(db);
    expect(Object.keys(phone())).toEqual(['something-else']);
  });

  it('goes on when the phone refuses a cancel, and tries it again the next time', async () => {
    const { db, ana, ben, plan } = await notebook();
    const gone = await plan(at(28, 20), ana);
    await scheduleReminders(db, gone);
    await deleteMeetup(db, gone);
    const missing = await plan(at(29, 20), ben);
    jest
      .mocked(Notifications.cancelScheduledNotificationAsync)
      .mockRejectedValueOnce(new Error('no'));
    await reconcileReminders(db);
    const theirs = [`${missing}:after`, `${missing}:before`];
    expect(Object.keys(phone()).sort()).toEqual([`${gone}:before`, ...theirs].sort());
    await reconcileReminders(db);
    expect(Object.keys(phone()).sort()).toEqual(theirs);
  });

  it('drops the records of a past Meetup once both have fired', async () => {
    const { db, ana, plan, rows } = await notebook();
    await scheduleReminders(db, await plan(at(28, 20), ana));
    jest.setSystemTime(at(31, 12));
    mockPhone.scheduled.clear();
    await reconcileReminders(db);
    expect(phone()).toEqual({});
    expect(rows()).toEqual([]);
  });
});

describe('notebookRestored', () => {
  /** A Snapshot with a past, a running and an upcoming Meetup, and a chosen timing. */
  async function snapshot() {
    jest.setSystemTime(at(19, 15));
    const { db, ana, ben, plan } = await notebook();
    await setNotificationTiming(db, 'before', '1h');
    const past = await plan(at(20, 20), ana);
    const running = await plan(at(23, 14), ben);
    const upcoming = await plan(at(28, 20), ana, ben);
    jest.setSystemTime(at(23, 15));
    return { payload: await exportNotebook(db), past, running, upcoming };
  }

  it('schedules what is still to come, and nothing for past Meetups', async () => {
    const { payload, running, upcoming } = await snapshot();
    const { db } = await notebook();
    await restoreNotebook(db, payload);
    await notebookRestored(db);
    expect(phone()).toEqual({
      [`${running}:after`]: { body: 'What do you remember about Ben?', at: at(23, 17) },
      [`${upcoming}:before`]: {
        body: 'Seeing Ana and Ben at 20:00 · nothing to follow up',
        at: at(28, 19),
      },
      [`${upcoming}:after`]: { body: 'What do you remember about Ana and Ben?', at: at(28, 23) },
    });
  });

  describe('permission', () => {
    const undecided = { granted: false, canAskAgain: true, status: 'undetermined' };

    it('is asked for once if a restored Meetup is still to come, before scheduling', async () => {
      const { payload, upcoming } = await snapshot();
      const { db } = await notebook();
      mockPhone.permission = undecided;
      jest.mocked(Notifications.requestPermissionsAsync).mockImplementationOnce((async () => {
        mockPhone.permission = { granted: true, canAskAgain: true, status: 'granted' };
        return mockPhone.permission;
      }) as never);
      jest.mocked(Notifications.requestPermissionsAsync).mockClear();
      await restoreNotebook(db, payload);
      await notebookRestored(db);
      expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
      expect(Object.keys(phone())).toContain(`${upcoming}:before`);
    });

    it.each([
      ['nothing is to come', undecided, true],
      ['it was denied', { granted: false, canAskAgain: false, status: 'denied' }, false],
    ])('is not asked for when %s', async (_, permission, later) => {
      const { payload } = await snapshot();
      if (later) jest.setSystemTime(at(30, 9));
      const { db } = await notebook();
      mockPhone.permission = permission;
      jest.mocked(Notifications.requestPermissionsAsync).mockClear();
      await restoreNotebook(db, payload);
      await notebookRestored(db);
      expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    });
  });

  it('cancels those of the notebook it replaced, also for a Meetup in both', async () => {
    const { db, ana, plan } = await notebook();
    const id = await plan(at(23, 16), ana);
    const old = await exportNotebook(db);
    await updateMeetup(db, id, { startsAt: at(29, 20), place: null, friendIds: [ana] });
    await scheduleReminders(db, id);
    const gone = await plan(at(30, 20), ana);
    await scheduleReminders(db, gone);
    mockPhone.scheduled.set('something-else', { body: 'Hi', at: at(29, 9) });

    await restoreNotebook(db, old);
    await notebookRestored(db);
    // Too soon for a before notification, so the old one must not stay.
    expect(phone()).toEqual({
      [`${id}:after`]: { body: 'What do you remember about Ana?', at: at(23, 19) },
      'something-else': { body: 'Hi', at: at(29, 9) },
    });
  });

  it('schedules the restored ones even if the phone keeps refusing to cancel an old one', async () => {
    const { payload, upcoming } = await snapshot();
    const { db } = await notebook();
    mockPhone.scheduled.set('replaced-meetup:after', { body: 'Old', at: at(30, 23) });
    const refuse = jest
      .mocked(Notifications.cancelScheduledNotificationAsync)
      .mockRejectedValue(new Error('no'));
    await restoreNotebook(db, payload);
    await notebookRestored(db);
    expect(Object.keys(phone())).toEqual(
      expect.arrayContaining([`${upcoming}:before`, `${upcoming}:after`]),
    );
    refuse.mockImplementation(async (id) => void mockPhone.scheduled.delete(id));
  });

  it('schedules nothing while notifications are denied, and catches up once they are allowed', async () => {
    const { payload, running, upcoming } = await snapshot();
    const { db } = await notebook();
    mockPhone.permission = { granted: false, canAskAgain: false, status: 'denied' };
    await restoreNotebook(db, payload);
    await notebookRestored(db);
    expect(phone()).toEqual({});
    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    mockPhone.permission = on;
    await reconcileReminders(db);
    expect(Object.keys(phone()).sort()).toEqual(
      [`${running}:after`, `${upcoming}:after`, `${upcoming}:before`].sort(),
    );
  });
});

it('brings the earliest notification forward for QA, otherwise unchanged', async () => {
  const { db, ana, ben, plan } = await notebook();
  await expect(notifySoonForTesting(db, 'before', 10)).rejects.toThrow('Plan a Meetup');
  const later = await plan(at(29, 20), ben);
  const id = await plan(at(28, 20), ana);
  await scheduleReminders(db, later);
  await scheduleReminders(db, id);
  const before = phone();
  await notifySoonForTesting(db, 'after', 10);
  expect(phone()).toEqual({
    ...before,
    [`${id}:after`]: {
      body: 'What do you remember about Ana?',
      at: new Date(2026, 11, 23, 15, 0, 10),
    },
  });
});

it('cancels both and forgets them when the Meetup is deleted', async () => {
  const { db, ana, plan, rows } = await notebook();
  const id = await plan(at(28, 20), ana);
  await scheduleReminders(db, id);
  await deleteMeetup(db, id);
  await cancelReminders(id);
  expect(phone()).toEqual({});
  expect(rows()).toEqual([]);
});

describe('Important dates', () => {
  const birthday = { kind: 'birthday', label: null, month: 3, day: 14, year: 1992 } as const;
  const secret = { kind: 'other', label: "Mum's funeral", month: 9, day: 2, year: null } as const;
  const undecided = { granted: false, canAskAgain: true, status: 'undetermined' };
  const yearly = (body: string, year: number, month: number, day: number) => ({
    body,
    at: new Date(year, month - 1, day, 9),
    yearly: true,
  });
  const agree = () =>
    jest.mocked(Notifications.requestPermissionsAsync).mockImplementationOnce((async () => {
      mockPhone.permission = on;
      return on;
    }) as never);

  async function dated() {
    const book = await notebook();
    const add = (
      friendId: string,
      details: Parameters<typeof addImportantDate>[2] = birthday,
    ): Promise<string> => addImportantDate(book.db, friendId, details, book.deps);
    return { ...book, add };
  }

  it('reminds at 09:00 on the day every year, without what the owner wrote', async () => {
    const { db, ana, ben, add } = await dated();
    const first = await add(ana);
    const second = await add(ben, secret);
    expect(await scheduleDateReminder(db, first)).toBe('scheduled');
    expect(await scheduleDateReminder(db, second)).toBe('scheduled');
    expect(phone()).toEqual({
      [`date:${first}`]: yearly("Ana's birthday today", 2027, 3, 14),
      [`date:${second}`]: yearly('An important date for Ben today', 2027, 9, 2),
    });
    const calls = jest.mocked(Notifications.scheduleNotificationAsync).mock.calls;
    expect(JSON.stringify(calls)).not.toMatch(/funeral|1992|34|35/);
    expect(calls[0]![0]).toMatchObject({
      content: { data: { kind: 'date', friendId: ana }, threadIdentifier: `date:${first}` },
      // Months count from 0 here.
      trigger: { month: 2, day: 14, hour: 9, minute: 0, channelId: 'important-dates' },
    });
  });

  it('sets a 29 February for one day in a leap year, and for the 28th every year before', async () => {
    const { db, ana, add } = await dated();
    const id = await add(ana, { ...birthday, month: 2, day: 29 });
    await scheduleDateReminder(db, id);
    expect(phone()).toEqual({ [`date:${id}`]: yearly("Ana's birthday today", 2027, 2, 28) });
    jest.setSystemTime(new Date(2027, 2, 1, 10));
    await reconcileReminders(db);
    expect(phone()).toEqual({
      [`date:${id}`]: { body: "Ana's birthday today", at: new Date(2028, 1, 29, 9) },
    });
  });

  describe('on the day, when Android is late', () => {
    const march = (hour: number, minute = 0, day = 14) => new Date(2027, 2, day, hour, minute);
    const thisYear = yearly("Ana's birthday today", 2027, 3, 14);
    async function late() {
      const book = await dated();
      const id = await book.add(book.ana);
      await scheduleDateReminder(book.db, id);
      return { ...book, id };
    }

    it('keeps the one still to be shown, whatever makes it look again, all day', async () => {
      const { db, ben, add, id } = await late();
      for (const now of [march(9), march(9, 5), march(23, 59)]) {
        jest.setSystemTime(now);
        await reconcileReminders(db);
        await scheduleDateReminder(db, await add(ben, secret));
        expect(phone()[`date:${id}`]).toEqual(thisYear);
      }
      jest.setSystemTime(march(0, 0, 15));
      await reconcileReminders(db);
      expect(phone()[`date:${id}`]).toEqual(yearly("Ana's birthday today", 2028, 3, 14));
    });

    it('keeps that of a 29 February, and sets the next one once it was shown', async () => {
      const { db, ana, add } = await dated();
      jest.setSystemTime(new Date(2028, 1, 1));
      const id = await add(ana, { ...birthday, month: 2, day: 29 });
      await scheduleDateReminder(db, id);
      const pending = phone();
      jest.setSystemTime(new Date(2028, 1, 29, 9, 5));
      await reconcileReminders(db);
      expect(phone()).toEqual(pending);
      // Shown: it was for one day, so the phone no longer has it.
      mockPhone.scheduled.clear();
      await reconcileReminders(db);
      expect(phone()).toEqual({ [`date:${id}`]: yearly("Ana's birthday today", 2029, 2, 28) });
    });

    it('still moves one that is changed to another day, or to today', async () => {
      const { db, ana, add, id } = await late();
      const other = await add(ana, { ...birthday, month: 9 });
      await scheduleDateReminder(db, other);
      jest.setSystemTime(march(9, 5));
      await updateImportantDate(db, id, { ...birthday, day: 20 });
      await scheduleDateReminder(db, id);
      await updateImportantDate(db, other, birthday);
      await scheduleDateReminder(db, other);
      expect(phone()).toEqual({
        [`date:${id}`]: yearly("Ana's birthday today", 2027, 3, 20),
        [`date:${other}`]: yearly("Ana's birthday today", 2028, 3, 14),
      });
    });

    it('still cancels it when the date is deleted', async () => {
      const { db, id } = await late();
      jest.setSystemTime(march(9, 5));
      await removeImportantDate(db, id);
      await refreshDateReminders(db);
      expect(phone()).toEqual({});
    });
  });

  it('replaces it when the date is changed, and cancels it when it is deleted', async () => {
    const { db, ana, add } = await dated();
    const id = await add(ana);
    await scheduleDateReminder(db, id);
    await updateImportantDate(db, id, { ...birthday, day: 15 });
    await scheduleDateReminder(db, id);
    expect(phone()).toEqual({ [`date:${id}`]: yearly("Ana's birthday today", 2027, 3, 15) });
    await removeImportantDate(db, id);
    await refreshDateReminders(db);
    expect(phone()).toEqual({});
  });

  it('follows the Friend: renamed, archived, unarchived and deleted', async () => {
    const { db, deps, ana, ben, add, plan } = await dated();
    const id = await add(ana);
    const meetup = await plan(at(28, 20), ben);
    await scheduleReminders(db, meetup);
    const others = phone();
    await scheduleDateReminder(db, id);
    await renameFriend(db, ana, 'Anita');
    await refreshNotificationsForFriend(db, ana);
    const theirs = { [`date:${id}`]: yearly("Anita's birthday today", 2027, 3, 14) };
    expect(phone()).toEqual({ ...others, ...theirs });
    await archiveFriend(db, ana, deps);
    await refreshDateReminders(db);
    expect(phone()).toEqual(others);
    await unarchiveFriend(db, ana);
    await friendUnarchived(db, ana);
    expect(phone()).toEqual({ ...others, ...theirs });
    // Also while notifications are off, or it would come once they are on again.
    mockPhone.permission = denied;
    await friendDeleted(db, await deleteFriend(db, ana));
    expect(phone()).toEqual(others);
  });

  it('asks for permission with the first one only, and catches up once it is given', async () => {
    const { db, ana, add } = await dated();
    mockPhone.permission = neverAsked;
    const id = await add(ana);
    expect(await scheduleDateReminder(db, id)).toBe('off');
    expect(await scheduleDateReminder(db, await add(ana, secret))).toBe('off');
    expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(phone()).toEqual({});
    mockPhone.permission = on;
    await reconcileReminders(db);
    expect(Object.keys(phone())).toHaveLength(2);
  });

  it('neither asks nor complains for an Archived friend, and asks once they are back', async () => {
    const { db, deps, ana, ben, add } = await dated();
    mockPhone.permission = undecided;
    await archiveFriend(db, ana, deps);
    const id = await add(ana);
    expect(await scheduleDateReminder(db, id)).toBe('scheduled');
    await notebookRestored(db);
    // Without any dates there is nothing to ask for.
    await friendUnarchived(db, ben);
    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    agree();
    await unarchiveFriend(db, ana);
    await friendUnarchived(db, ana);
    expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(Object.keys(phone())).toEqual([`date:${id}`]);
  });

  it('asks after a restore, and sets the restored ones in place of the old', async () => {
    const old = await dated();
    const id = await old.add(old.ana);
    const payload = await exportNotebook(old.db);
    const { db, ben, add } = await dated();
    await scheduleDateReminder(db, await add(ben, secret));
    mockPhone.permission = undecided;
    agree();
    await restoreNotebook(db, payload);
    await notebookRestored(db);
    expect(phone()).toEqual({ [`date:${id}`]: yearly("Ana's birthday today", 2027, 3, 14) });
  });

  it('says when the phone refuses it, and still sets the others', async () => {
    const { db, ana, ben, add } = await dated();
    const refused = await add(ana);
    const fine = await add(ben, secret);
    jest.mocked(Notifications.scheduleNotificationAsync).mockRejectedValueOnce(new Error('no'));
    expect(await scheduleDateReminder(db, refused)).toBe('failed');
    expect(Object.keys(phone())).toEqual([`date:${fine}`]);
  });

  it.each(['ios', 'android'] as const)(
    'keeps the soonest that fit next to the Meetups on iPhone only: %s',
    async (os) => {
      const platform = jest.replaceProperty(Platform, 'OS', os);
      try {
        const { db, ana, plan, add } = await dated();
        await scheduleReminders(db, await plan(at(28, 20), ana));
        for (let n = 0; n < 70; n++) {
          await add(ana, { ...birthday, month: 1 + Math.floor(n / 20), day: 1 + (n % 20) });
        }
        await reconcileReminders(db);
        const dates = Object.entries(phone()).filter(([id]) => id.startsWith('date:'));
        // Two for the Meetup, and ten kept free.
        expect(dates).toHaveLength(os === 'ios' ? 52 : 70);
        const last = Math.max(...dates.map(([, { at: when }]) => when.getTime()));
        expect(new Date(last)).toEqual(
          new Date(2027, os === 'ios' ? 2 : 3, os === 'ios' ? 12 : 10, 9),
        );
      } finally {
        platform.restore();
      }
    },
  );

  it('sets them even if a Meetup cannot be', async () => {
    const { db, ana, plan, add } = await dated();
    await plan(at(28, 20), ana);
    const id = await add(ana);
    jest.mocked(Notifications.scheduleNotificationAsync).mockRejectedValueOnce(new Error('no'));
    await expect(reconcileReminders(db)).rejects.toThrow('no');
    expect(Object.keys(phone())).toEqual([`date:${id}`]);
  });

  it('brings the next one forward for QA', async () => {
    const { db, ana, ben, add } = await dated();
    await expect(notifySoonForTesting(db, 'date', 10)).rejects.toThrow('Important date');
    await add(ben, secret);
    const id = await add(ana);
    await notifySoonForTesting(db, 'date', 10);
    expect(phone()).toEqual({
      [`date:${id}`]: { body: "Ana's birthday today", at: new Date(2026, 11, 23, 15, 0, 10) },
    });
  });
});
