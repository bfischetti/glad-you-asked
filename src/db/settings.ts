import {
  AFTER_TIMINGS,
  BEFORE_TIMINGS,
  DEFAULT_AFTER_TIMING,
  DEFAULT_BEFORE_TIMING,
  type AfterTiming,
  type BeforeTiming,
} from '@/domain/notificationTiming';

/** The part of expo-sqlite's `SQLiteDatabase` this repository needs. */
export interface SettingsDatabase {
  getFirstAsync<T>(source: string, ...params: string[]): Promise<T | null>;
  runAsync(source: string, ...params: string[]): Promise<unknown>;
}

/** When Meetup notifications fire, ready for the rules in `src/domain/notificationTiming.ts`. */
export interface NotificationTimings {
  readonly before: BeforeTiming;
  readonly after: AfterTiming;
}

const KEYS = {
  before: 'notification_timing_before',
  after: 'notification_timing_after',
} as const satisfies Record<keyof NotificationTimings, string>;

/** The stored timings, or the default for any not chosen yet. */
export async function getNotificationTimings(db: SettingsDatabase): Promise<NotificationTimings> {
  const [before, after] = [await read(db, KEYS.before), await read(db, KEYS.after)];
  return {
    before: BEFORE_TIMINGS.find((timing) => timing === before) ?? DEFAULT_BEFORE_TIMING,
    after: AFTER_TIMINGS.find((timing) => timing === after) ?? DEFAULT_AFTER_TIMING,
  };
}

export async function setNotificationTiming<K extends keyof NotificationTimings>(
  db: SettingsDatabase,
  kind: K,
  timing: NotificationTimings[K],
): Promise<void> {
  await db.runAsync(
    'INSERT INTO setting (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
    KEYS[kind],
    timing,
  );
}

async function read(db: SettingsDatabase, key: string): Promise<string | undefined> {
  const row = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM setting WHERE key = ?',
    key,
  );
  return row?.value;
}
