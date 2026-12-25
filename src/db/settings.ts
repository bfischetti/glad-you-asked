import {
  AFTER_TIMINGS,
  BEFORE_TIMINGS,
  DEFAULT_AFTER_TIMING,
  DEFAULT_BEFORE_TIMING,
  type AfterTiming,
  type BeforeTiming,
} from '@/domain/notificationTiming';

import { putBackupPlace, type BackupPlace } from './cloudBackup';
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

const APP_LOCK_KEY = 'app_lock';

/** Off until the owner turns it on. Belongs to this phone, so it isn't in a Snapshot. */
export async function getAppLock(db: SqlDatabase): Promise<boolean> {
  return (await read(db, APP_LOCK_KEY)) === 'on';
}

export async function setAppLock(db: SqlDatabase, on: boolean): Promise<void> {
  await write(db, APP_LOCK_KEY, on ? 'on' : 'off');
}

const FIRST_LAUNCH_KEY = 'first_launch_done';

/** Whether the owner tapped "Get started" on the welcome screen, or had a notebook before it. */
export async function isFirstLaunchDone(db: SqlDatabase): Promise<boolean> {
  return (await read(db, FIRST_LAUNCH_KEY)) === 'yes';
}

export async function markFirstLaunchDone(db: SqlDatabase): Promise<void> {
  await write(db, FIRST_LAUNCH_KEY, 'yes');
}

/** How Snapshots are written while backups are on. */
export type BackupMode = 'plain' | 'encrypted';

// About this phone, so not in NOTEBOOK_SETTINGS: a restore must not turn backups on or off.
const BACKUP_MODE_KEY = 'backup_mode';
const LAST_BACKUP_MODE_KEY = 'backup_last_mode';
const LAST_SNAPSHOT_KEY = 'backup_last_snapshot_at';
const SNAPSHOT_FAILED_KEY = 'backup_failed_at';
const PHRASE_SLOT_KEY = 'recovery_phrase_slot';
const UNFINISHED_PHRASE_KEY = 'recovery_phrase_unfinished';

/** Null while backups are off, as they are until the owner turns them on. */
export async function getBackupMode(db: SqlDatabase): Promise<BackupMode | null> {
  return toBackupMode(await read(db, BACKUP_MODE_KEY));
}

function toBackupMode(stored: string | undefined): BackupMode | null {
  return stored === 'plain' || stored === 'encrypted' ? stored : null;
}

export async function setBackupMode(db: SqlDatabase, mode: BackupMode): Promise<void> {
  await write(db, BACKUP_MODE_KEY, mode);
}

/** Backups are off from now on. The mode is remembered, to suggest it next time. */
export async function clearBackupMode(db: SqlDatabase): Promise<void> {
  const mode = await getBackupMode(db);
  if (mode === null) return;
  await writeTx(db, async (tx) => {
    await put(tx, LAST_BACKUP_MODE_KEY, mode);
    await remove(tx, BACKUP_MODE_KEY);
  });
}

/** The mode when backups were last turned off; null if they never were. */
export async function getLastBackupMode(db: SqlDatabase): Promise<BackupMode | null> {
  return toBackupMode(await read(db, LAST_BACKUP_MODE_KEY));
}

/** When the last Snapshot was taken; null before the first. */
export async function getLastSnapshotAt(db: SqlDatabase): Promise<Date | null> {
  const stored = await read(db, LAST_SNAPSHOT_KEY);
  return stored === undefined ? null : new Date(stored);
}

/** Also forgets an earlier failure. */
export async function setLastSnapshotAt(db: SqlDatabase, at: Date): Promise<void> {
  await writeTx(db, (tx) => putLastSnapshotAt(tx, at));
}

async function putLastSnapshotAt(tx: Tx, at: Date): Promise<void> {
  await put(tx, LAST_SNAPSHOT_KEY, at.toISOString());
  await remove(tx, SNAPSHOT_FAILED_KEY);
}

/** When an automatic Snapshot last failed; null once one has succeeded since. */
export async function getSnapshotFailedAt(db: SqlDatabase): Promise<Date | null> {
  const stored = await read(db, SNAPSHOT_FAILED_KEY);
  return stored === undefined ? null : new Date(stored);
}

export async function setSnapshotFailedAt(db: SqlDatabase, at: Date): Promise<void> {
  await write(db, SNAPSHOT_FAILED_KEY, at.toISOString());
}

/**
 * Where the phone's secure storage holds a Recovery phrase. There are two, so that a new phrase
 * can be tried while the one in use stays as it is.
 */
export type PhraseSlot = 'a' | 'b';

const isSlot = (value: unknown): value is PhraseSlot => value === 'a' || value === 'b';

/** The slot of the Recovery phrase in use; null when there is none. */
export async function getPhraseSlot(db: SqlDatabase): Promise<PhraseSlot | null> {
  const slot = await read(db, PHRASE_SLOT_KEY);
  return isSlot(slot) ? slot : null;
}

/** A new Recovery phrase that doesn't count yet, and the Snapshot being made with it. */
export interface UnfinishedPhrase {
  readonly slot: PhraseSlot;
  /** Null while restoring, where the phrase counts before a Snapshot is made with it. */
  readonly snapshotName: string | null;
}

export async function getUnfinishedPhrase(db: SqlDatabase): Promise<UnfinishedPhrase | null> {
  const [slot, snapshotName] = (await read(db, UNFINISHED_PHRASE_KEY))?.split(' ') ?? [];
  return isSlot(slot) ? { slot, snapshotName: snapshotName || null } : null;
}

export async function setUnfinishedPhrase(
  db: SqlDatabase,
  { slot, snapshotName }: UnfinishedPhrase,
): Promise<void> {
  await write(db, UNFINISHED_PHRASE_KEY, `${slot} ${snapshotName ?? ''}`);
}

export async function forgetUnfinishedPhrase(db: SqlDatabase): Promise<void> {
  await writeTx(db, (tx) => remove(tx, UNFINISHED_PHRASE_KEY));
}

/** The unfinished phrase is in use from now on, and backups are on and encrypted. All or nothing. */
export async function switchToNewPhrase(
  db: SqlDatabase,
  { slot, snapshotAt }: { readonly slot: PhraseSlot; readonly snapshotAt: Date },
): Promise<void> {
  await writeTx(db, async (tx) => {
    await put(tx, PHRASE_SLOT_KEY, slot);
    await put(tx, BACKUP_MODE_KEY, 'encrypted');
    await putLastSnapshotAt(tx, snapshotAt);
    await remove(tx, UNFINISHED_PHRASE_KEY);
  });
}

/**
 * With a restored notebook: backups are on in `mode`, without a Snapshot yet. If the app is killed
 * before the first one, the next automatic one makes it. The unfinished phrase, if there is one,
 * is in use from now on. `place` is null to leave where they are saved as it is.
 */
export async function putRestoredBackups(
  tx: Tx,
  {
    mode,
    slot,
    place,
  }: {
    readonly mode: BackupMode;
    readonly slot: PhraseSlot | null;
    readonly place: BackupPlace | null;
  },
): Promise<void> {
  await put(tx, BACKUP_MODE_KEY, mode);
  if (place) await putBackupPlace(tx, place);
  await remove(tx, LAST_SNAPSHOT_KEY);
  await remove(tx, SNAPSHOT_FAILED_KEY);
  if (slot) await put(tx, PHRASE_SLOT_KEY, slot);
  await remove(tx, UNFINISHED_PHRASE_KEY);
}

async function write(db: SqlDatabase, key: string, value: string): Promise<void> {
  await writeTx(db, (tx) => put(tx, key, value));
}

async function put(tx: Tx, key: string, value: string): Promise<void> {
  await tx.runAsync('INSERT OR REPLACE INTO setting (key, value) VALUES (?, ?)', [key, value]);
}

async function remove(tx: Tx, key: string): Promise<void> {
  await tx.runAsync('DELETE FROM setting WHERE key = ?', [key]);
}

async function read(db: SqlDatabase, key: string): Promise<string | undefined> {
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM setting WHERE key = ?', [
    key,
  ]);
  return row?.value;
}
