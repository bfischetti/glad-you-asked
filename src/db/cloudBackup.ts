import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';

import type { CloudProblem } from '@/backup/cloudError';
import { snapshotTimeFromName } from '@/domain/snapshotSchedule';

import type { BackupMode } from './settings';
import { writeTx, type SqlDatabase, type Tx } from './tx';

/** A Snapshot on this phone that is to be copied to the cloud. */
export interface WaitingCopy {
  readonly name: string;
  readonly mode: BackupMode;
  /** When the oldest Snapshot was made that hasn't been copied, nor any after it. */
  readonly since: Date;
}

/** The newest Snapshot that has arrived in the cloud. */
export interface ArrivedCopy {
  readonly at: Date;
  readonly mode: BackupMode;
}

// About this phone, so not in NOTEBOOK_SETTINGS: a restore must not start sending backups away.
const KEYS = {
  place: 'backup_place',
  account: 'backup_cloud_account',
  phone: 'backup_phone_id',
  waiting: 'backup_cloud_waiting',
  arrived: 'backup_cloud_arrived',
  problem: 'backup_cloud_problem',
  unsettled: 'backup_cloud_unsettled',
} as const;

/** Where backups are saved: always on this phone, and with `cloud` also there. */
export type BackupPlace = 'cloud' | 'phone';

/** Null until the owner has chosen; until then backups stay on this phone. */
export async function getBackupPlace(db: SqlDatabase): Promise<BackupPlace | null> {
  return ((await read(db, KEYS.place)) as BackupPlace | undefined) ?? null;
}

export async function setBackupPlace(db: SqlDatabase, place: BackupPlace): Promise<void> {
  await writeTx(db, (tx) => putBackupPlace(tx, place));
}

export async function putBackupPlace(tx: Tx, place: BackupPlace): Promise<void> {
  await put(tx, KEYS.place, place);
  if (place === 'cloud') return;
  // Nothing waits any more. What has arrived is still there, so that stays known.
  await remove(tx, KEYS.waiting);
  await remove(tx, KEYS.problem);
}

/** The account to show, while signed in to one. Never log it. */
export async function getCloudAccount(db: SqlDatabase): Promise<string | null> {
  return (await read(db, KEYS.account)) ?? null;
}

/**
 * Signed in, or out with null. After signing in to another account than before, it isn't known what
 * has arrived there. That includes after signing out, as the old account is then forgotten. Nor is it
 * known when access was lost: Google may have deleted what was there along with it.
 */
export async function setCloudAccount(db: SqlDatabase, email: string | null): Promise<void> {
  const isKnown =
    (await getCloudAccount(db)) === email && (await getCloudProblem(db)) !== 'accessLost';
  await writeTx(db, async (tx) => {
    if (email === null) return remove(tx, KEYS.account);
    await put(tx, KEYS.account, email);
    await remove(tx, KEYS.problem);
    if (!isKnown) await remove(tx, KEYS.arrived);
  });
}

/** This install's ID in the cloud: random, and made when first needed. */
export async function getPhoneId(db: SqlDatabase, random: () => string): Promise<string> {
  await writeTx(db, (tx) =>
    tx.runAsync('INSERT OR IGNORE INTO setting (key, value) VALUES (?, ?)', [KEYS.phone, random()]),
  );
  return (await read(db, KEYS.phone))!;
}

/** The Snapshot to copy; null when none is to go. */
export async function getWaitingCopy(db: SqlDatabase): Promise<WaitingCopy | null> {
  const stored = await readJson<{ name: string; mode: BackupMode; since: string }>(
    db,
    KEYS.waiting,
  );
  return stored && { ...stored, since: new Date(stored.since) };
}

/** Only the newest waits: it holds everything the ones before it did. */
export async function setWaitingCopy(
  db: SqlDatabase,
  { name, mode, at }: { readonly name: string; readonly mode: BackupMode; readonly at: Date },
): Promise<void> {
  const since = (await getWaitingCopy(db))?.since ?? at;
  await writeTx(db, (tx) => put(tx, KEYS.waiting, JSON.stringify({ name, mode, since })));
}

export async function forgetWaitingCopy(db: SqlDatabase, name: string): Promise<void> {
  if ((await getWaitingCopy(db))?.name !== name) return;
  await writeTx(db, (tx) => remove(tx, KEYS.waiting));
}

export async function getArrivedCopy(db: SqlDatabase): Promise<ArrivedCopy | null> {
  const stored = await readJson<{ at: string; mode: BackupMode }>(db, KEYS.arrived);
  return stored && { ...stored, at: new Date(stored.at) };
}

/** What was found when looking in the cloud; null for nothing of this phone. */
export async function noteArrivedCopy(db: SqlDatabase, arrived: ArrivedCopy | null): Promise<void> {
  await writeTx(db, (tx) =>
    arrived ? put(tx, KEYS.arrived, JSON.stringify(arrived)) : remove(tx, KEYS.arrived),
  );
}

/** It is in the cloud and may stay there. A newer one may be waiting by now. */
export async function setArrivedCopy(
  db: SqlDatabase,
  { name, ...arrived }: ArrivedCopy & { readonly name: string },
): Promise<void> {
  const waiting = await getWaitingCopy(db);
  await setUnsettledFile(db, null);
  await writeTx(db, async (tx) => {
    await put(tx, KEYS.arrived, JSON.stringify(arrived));
    await remove(tx, KEYS.problem);
    if (waiting?.name === name) await remove(tx, KEYS.waiting);
    else if (waiting) {
      await put(
        tx,
        KEYS.waiting,
        JSON.stringify({ ...waiting, since: snapshotTimeFromName(waiting.name) }),
      );
    }
  });
}

/** Why the last copy didn't arrive; null once one has. */
export async function getCloudProblem(db: SqlDatabase): Promise<CloudProblem | null> {
  return ((await read(db, KEYS.problem)) as CloudProblem | undefined) ?? null;
}

export async function setCloudProblem(db: SqlDatabase, problem: CloudProblem): Promise<void> {
  await writeTx(db, (tx) => put(tx, KEYS.problem, problem));
}

/**
 * A file that may be in the cloud although nobody knows yet whether it should. Noted before it is
 * sent, so that it can still be taken back if the app is killed on the way. One for each account,
 * as it can only be taken back while signed in to the one it went to.
 */
export async function getUnsettledFile(db: SqlDatabase): Promise<string | null> {
  return (await getUnsettledFiles(db))[accountKey(await getCloudAccount(db))] ?? null;
}

export async function setUnsettledFile(db: SqlDatabase, cloudName: string | null): Promise<void> {
  const files = await getUnsettledFiles(db);
  const key = accountKey(await getCloudAccount(db));
  if (cloudName === null) delete files[key];
  else files[key] = cloudName;
  await writeTx(db, (tx) => put(tx, KEYS.unsettled, JSON.stringify(files)));
}

const getUnsettledFiles = async (db: SqlDatabase) =>
  (await readJson<Record<string, string>>(db, KEYS.unsettled)) ?? {};

/** The account itself is forgotten when signing out, so this only recognises it. */
const accountKey = (email: string | null) =>
  email === null ? '' : bytesToHex(sha256(utf8ToBytes(email.toLowerCase()))).slice(0, 16);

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

async function readJson<T>(db: SqlDatabase, key: string): Promise<T | null> {
  const stored = await read(db, key);
  return stored === undefined ? null : (JSON.parse(stored) as T);
}
