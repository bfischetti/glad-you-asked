import { nativeApplicationVersion } from 'expo-application';
import { getRandomBytes } from 'expo-crypto';

import { exportNotebook, restoreNotebook } from '@/db/notebook';
import {
  clearBackupMode,
  forgetUnfinishedPhrase,
  getBackupMode,
  getLastSnapshotAt,
  getPhraseSlot,
  getUnfinishedPhrase,
  putRestoredBackups,
  setBackupMode,
  setLastSnapshotAt,
  setSnapshotFailedAt,
  setUnfinishedPhrase,
  switchToNewPhrase,
  type BackupMode,
  type PhraseSlot,
} from '@/db/settings';
import type { SqlDatabase } from '@/db/tx';
import { encodePayload, type NotebookPayload } from '@/domain/notebookPayload';
import { deriveSnapshotKey } from '@/domain/recoveryPhrase';
import { encodeSnapshot } from '@/domain/snapshot';
import { shouldSnapshot, snapshotFileName, snapshotsToDelete } from '@/domain/snapshotSchedule';

import { deletePhrase, readPhrase, storePhrase } from './phraseStore';
import type { BackupTarget } from './target';

const listeners = new Set<() => void>();

/** Calls back when a Snapshot was taken or failed, and when backups are turned on or off. Returns the unsubscribe. */
export function onBackupsChanged(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

const changed = () => listeners.forEach((listener) => listener());

let queue: Promise<unknown> = Promise.resolve();

/**
 * Takes a Not encrypted Snapshot of the notebook, then deletes the oldest beyond the 10 kept.
 * One at a time. Rejects if the Snapshot wasn't stored; the older ones are then untouched.
 */
export function takePlainSnapshot(db: SqlDatabase, target: BackupTarget): Promise<string> {
  return inTurn(() => snapshot(db, target, 'plain'));
}

/**
 * Takes a Snapshot in the current mode, however new the last one is, and returns its name. It
 * counts like any other. Rejects if backups are off or it wasn't stored.
 */
export function takeSnapshotToExport(db: SqlDatabase, target: BackupTarget): Promise<string> {
  return inTurn(async () => {
    const mode = await getBackupMode(db);
    if (mode === null) throw new Error('Backups are off');
    return snapshot(db, target, mode);
  });
}

/**
 * For after a Note was saved: a Snapshot if backups are on and the last one is an hour old. Never
 * rejects. A failure is kept for Settings → Backup, and the next saved Note tries again.
 */
export async function takeAutomaticSnapshot(db: SqlDatabase, target: BackupTarget): Promise<void> {
  // Decided in turn, so that two Notes saved together don't both find the last one too old.
  await inTurn(async () => {
    const mode = await getBackupMode(db);
    if (mode === null) return;
    const now = new Date();
    if (!shouldSnapshot({ lastSnapshotAt: await getLastSnapshotAt(db), now })) return;
    try {
      await snapshot(db, target, mode);
    } catch {
      await setSnapshotFailedAt(db, now);
      changed();
    }
  }).catch(() => {});
}

/**
 * Takes a Snapshot, then turns Not encrypted backups on, or switches to them. If it fails,
 * backups stay off or in the old mode. The Recovery phrase is kept for older Snapshots.
 */
export function turnOnPlainBackups(db: SqlDatabase, target: BackupTarget): Promise<void> {
  return turnOn(db, target, 'plain');
}

/** The same, encrypted with the Recovery phrase already in use. */
export function turnOnEncryptedBackups(db: SqlDatabase, target: BackupTarget): Promise<void> {
  return turnOn(db, target, 'encrypted');
}

function turnOn(db: SqlDatabase, target: BackupTarget, mode: BackupMode): Promise<void> {
  return inTurn(async () => {
    await snapshot(db, target, mode);
    await setBackupMode(db, mode);
    changed();
  });
}

/**
 * No more automatic Snapshots. Those taken and the Recovery phrase are kept. In turn, so that a
 * switch of mode still going on can't turn backups on again.
 */
export function turnOffBackups(db: SqlDatabase): Promise<void> {
  return inTurn(async () => {
    await clearBackupMode(db);
    changed();
  });
}

/**
 * Turns on Encrypted backups with a new Recovery phrase. The phrase counts only once a Snapshot
 * made with it is stored. If anything fails before that, both are dropped, and the mode and the
 * phrase in use stay as they were.
 */
export function startWithNewPhrase(
  db: SqlDatabase,
  target: BackupTarget,
  phrase: string,
): Promise<void> {
  return inTurn(async () => {
    await dropUnfinished(db, target);
    const previous = await getPhraseSlot(db);
    const slot = otherSlot(previous);
    const { name, createdAt, file } = await makeSnapshot(db, target, deriveSnapshotKey(phrase));
    // Noted first: if the app is killed from here on, the next launch cleans up.
    await setUnfinishedPhrase(db, { slot, snapshotName: name });
    try {
      await storePhrase(slot, phrase);
      await target.upload(name, file);
      await switchToNewPhrase(db, { slot, snapshotAt: createdAt });
    } catch (error) {
      await dropUnfinished(db, target).catch(() => {});
      throw error;
    }
    if (previous) await deletePhrase(previous).catch(() => {});
    await deleteOld(target, name).catch(() => {});
    changed();
  });
}

/**
 * Replaces the notebook with one from `openSnapshot`, then turns backups on in the Snapshot's
 * mode with a first Snapshot. `phrase` opened an encrypted one, and is the one in use from then
 * on. Rejects if the notebook couldn't be replaced; nothing has changed then. Resolves to whether
 * backups are on: if only the Snapshot fails, the notebook stays restored and they are off.
 */
export function restoreSnapshot(
  db: SqlDatabase,
  target: BackupTarget,
  { payload, phrase }: { readonly payload: NotebookPayload; readonly phrase: string | null },
): Promise<boolean> {
  return inTurn(async () => {
    await dropUnfinished(db, target);
    const mode = phrase === null ? 'plain' : 'encrypted';
    const previous = await getPhraseSlot(db);
    const slot = phrase === null || (await isPhraseInUse(db, phrase)) ? null : otherSlot(previous);
    try {
      if (slot && phrase !== null) {
        await setUnfinishedPhrase(db, { slot, snapshotName: null });
        await storePhrase(slot, phrase);
      }
      await restoreNotebook(db, payload, (tx) => putRestoredBackups(tx, { mode, slot }));
    } catch (error) {
      await dropUnfinished(db, target).catch(() => {});
      throw error;
    }
    if (slot && previous) await deletePhrase(previous).catch(() => {});
    try {
      await snapshot(db, target, mode);
      return true;
    } catch {
      // The notebook is restored, so this may not reject any more.
      await clearBackupMode(db).catch(() => {});
      return false;
    } finally {
      changed();
    }
  });
}

const otherSlot = (slot: PhraseSlot | null): PhraseSlot => (slot === 'a' ? 'b' : 'a');

/** Whether it is the stored Recovery phrase. */
export async function isPhraseInUse(db: SqlDatabase, phrase: string): Promise<boolean> {
  return (await getRecoveryPhrase(db).catch(() => null)) === phrase;
}

/** Call when the app opens: drops a new phrase if the app was killed before it counted. */
export async function dropUnfinishedPhrase(db: SqlDatabase, target: BackupTarget): Promise<void> {
  await inTurn(() => dropUnfinished(db, target)).catch(() => {});
}

async function dropUnfinished(db: SqlDatabase, target: BackupTarget): Promise<void> {
  const unfinished = await getUnfinishedPhrase(db);
  if (!unfinished) return;
  const { slot, snapshotName } = unfinished;
  const stored = await target.listBackups();
  if (snapshotName !== null && stored.some(({ name }) => name === snapshotName)) {
    await target.delete(snapshotName);
  }
  await deletePhrase(slot);
  await forgetUnfinishedPhrase(db);
}

/** The Recovery phrase in use; null when there is none. Never log it or put it in a route. */
export async function getRecoveryPhrase(db: SqlDatabase): Promise<string | null> {
  const slot = await getPhraseSlot(db);
  return slot && readPhrase(slot);
}

/** Whether there is one that can be read. */
export async function hasRecoveryPhrase(db: SqlDatabase): Promise<boolean> {
  return (await getRecoveryPhrase(db).catch(() => null)) !== null;
}

function inTurn<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task);
  queue = run.catch(() => {});
  return run;
}

/** Returns its name. */
async function snapshot(db: SqlDatabase, target: BackupTarget, mode: BackupMode): Promise<string> {
  const key = mode === 'encrypted' ? await currentKey(db) : null;
  const { name, createdAt, file } = await makeSnapshot(db, target, key);
  await target.upload(name, file);
  await setLastSnapshotAt(db, createdAt);
  // The Snapshot is safe by now. Any left over are deleted after the next one.
  await deleteOld(target, name).catch(() => {});
  changed();
  return name;
}

/** Throws without a phrase: better no Snapshot than one that anybody can read. */
async function currentKey(db: SqlDatabase): Promise<Uint8Array> {
  const phrase = await getRecoveryPhrase(db);
  if (phrase === null)
    throw new Error('Encrypted backups are on, but no Recovery phrase is stored');
  return deriveSnapshotKey(phrase);
}

/** Not stored yet. Not encrypted without a key. */
async function makeSnapshot(db: SqlDatabase, target: BackupTarget, key: Uint8Array | null) {
  const createdAt = new Date();
  const notebook = await exportNotebook(db);
  const file = encodeSnapshot({
    payload: encodePayload(notebook),
    createdAt,
    schemaVersion: notebook.schemaVersion,
    appVersion: nativeApplicationVersion ?? '',
    encryption: key ? { key, randomBytes: getRandomBytes } : undefined,
  });
  const taken = (await target.listBackups()).map(({ name }) => name);
  return { name: snapshotFileName(createdAt, taken), createdAt, file };
}

async function deleteOld(target: BackupTarget, justTaken: string): Promise<void> {
  const stored = await target.listBackups();
  const newest = stored.find(({ name }) => name === justTaken);
  if (!newest) return;
  for (const { name } of snapshotsToDelete(stored, newest)) {
    await target.delete(name).catch(() => {});
  }
}
