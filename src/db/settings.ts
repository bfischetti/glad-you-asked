import {
  AFTER_TIMINGS,
  BEFORE_TIMINGS,
  DEFAULT_AFTER_TIMING,
  DEFAULT_BEFORE_TIMING,
  type AfterTiming,
  type BeforeTiming,
} from '@/domain/notificationTiming';

import { writeTx, type SqlDatabase } from './tx';

/** When Meetup notifications fire, ready for the rules in `src/domain/notificationTiming.ts`. */
export interface NotificationTimings {
  readonly before: BeforeTiming;
  readonly after: AfterTiming;
}

const KEYS = {
  before: 'notification_timing_before',
  after: 'notification_timing_after',
} as const satisfies Record<keyof NotificationTimings, string>;

/**
 * The settings that go into a Snapshot and are replaced by a restore. Any other is about this
 * phone, like whether it asked to allow notifications, and stays on it.
 */
export const NOTEBOOK_SETTINGS: readonly string[] = Object.values(KEYS);

/** The stored timings, or the default for any not chosen yet. */
export async function getNotificationTimings(db: SqlDatabase): Promise<NotificationTimings> {
  const [before, after] = [await read(db, KEYS.before), await read(db, KEYS.after)];
  return {
    before: BEFORE_TIMINGS.find((timing) => timing === before) ?? DEFAULT_BEFORE_TIMING,
    after: AFTER_TIMINGS.find((timing) => timing === after) ?? DEFAULT_AFTER_TIMING,
  };
}

export async function setNotificationTiming<K extends keyof NotificationTimings>(
  db: SqlDatabase,
  kind: K,
  timing: NotificationTimings[K],
): Promise<void> {
  await writeTx(db, (tx) =>
    tx.runAsync(
      'INSERT INTO setting (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
      [KEYS[kind], timing],
    ),
  );
}

const PERMISSION_ASKED_KEY = 'notification_permission_asked';

/** Whether the owner has ever been asked to allow notifications. */
export async function wasNotificationPermissionAsked(db: SqlDatabase): Promise<boolean> {
  return (await read(db, PERMISSION_ASKED_KEY)) === 'yes';
}

export async function markNotificationPermissionAsked(db: SqlDatabase): Promise<void> {
  await writeTx(db, (tx) =>
    tx.runAsync('INSERT OR REPLACE INTO setting (key, value) VALUES (?, ?)', [
      PERMISSION_ASKED_KEY,
      'yes',
    ]),
  );
}

async function read(db: SqlDatabase, key: string): Promise<string | undefined> {
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM setting WHERE key = ?', [
    key,
  ]);
  return row?.value;
}
