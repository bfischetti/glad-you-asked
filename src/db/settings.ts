import {
  AFTER_TIMINGS,
  BEFORE_TIMINGS,
  DEFAULT_AFTER_TIMING,
  DEFAULT_BEFORE_TIMING,
  type AfterTiming,
  type BeforeTiming,
} from '@/domain/notificationTiming';

import { writeTx, type SqlDatabase, type Tx } from './tx';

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

/** How Snapshots are written while backups are on. */
export type BackupMode = 'plain' | 'encrypted';

// About this phone, so not in NOTEBOOK_SETTINGS: a restore must not turn backups on or off.
const BACKUP_MODE_KEY = 'backup_mode';
const LAST_SNAPSHOT_KEY = 'backup_last_snapshot_at';
const SNAPSHOT_FAILED_KEY = 'backup_failed_at';

/** Null while backups are off, as they are until the owner turns them on. */
export async function getBackupMode(db: SqlDatabase): Promise<BackupMode | null> {
  const mode = await read(db, BACKUP_MODE_KEY);
  return mode === 'plain' || mode === 'encrypted' ? mode : null;
}

export async function setBackupMode(db: SqlDatabase, mode: BackupMode): Promise<void> {
  await write(db, BACKUP_MODE_KEY, mode);
}

/** When the last Snapshot was taken; null before the first. */
export async function getLastSnapshotAt(db: SqlDatabase): Promise<Date | null> {
  const stored = await read(db, LAST_SNAPSHOT_KEY);
  return stored === undefined ? null : new Date(stored);
}

/** Also forgets an earlier failure. */
export async function setLastSnapshotAt(db: SqlDatabase, at: Date): Promise<void> {
  await writeTx(db, async (tx) => {
    await put(tx, LAST_SNAPSHOT_KEY, at.toISOString());
    await tx.runAsync('DELETE FROM setting WHERE key = ?', [SNAPSHOT_FAILED_KEY]);
  });
}

/** When an automatic Snapshot last failed; null once one has succeeded since. */
export async function getSnapshotFailedAt(db: SqlDatabase): Promise<Date | null> {
  const stored = await read(db, SNAPSHOT_FAILED_KEY);
  return stored === undefined ? null : new Date(stored);
}

export async function setSnapshotFailedAt(db: SqlDatabase, at: Date): Promise<void> {
  await write(db, SNAPSHOT_FAILED_KEY, at.toISOString());
}

async function write(db: SqlDatabase, key: string, value: string): Promise<void> {
  await writeTx(db, (tx) => put(tx, key, value));
}

async function put(tx: Tx, key: string, value: string): Promise<void> {
  await tx.runAsync('INSERT OR REPLACE INTO setting (key, value) VALUES (?, ?)', [key, value]);
}

async function read(db: SqlDatabase, key: string): Promise<string | undefined> {
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM setting WHERE key = ?', [
    key,
  ]);
  return row?.value;
}
