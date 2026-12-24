import { nativeApplicationVersion } from 'expo-application';

import { exportNotebook } from '@/db/notebook';
import {
  getBackupMode,
  getLastSnapshotAt,
  setBackupMode,
  setLastSnapshotAt,
  setSnapshotFailedAt,
} from '@/db/settings';
import type { SqlDatabase } from '@/db/tx';
import { encodePayload } from '@/domain/notebookPayload';
import { encodeSnapshot } from '@/domain/snapshot';
import { shouldSnapshot, snapshotFileName, snapshotsToDelete } from '@/domain/snapshotSchedule';

import type { BackupTarget } from './target';

const listeners = new Set<() => void>();

/** Calls back when a Snapshot was taken or failed, and when backups are turned on. Returns the unsubscribe. */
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
export function takeSnapshot(db: SqlDatabase, target: BackupTarget): Promise<void> {
  return inTurn(() => snapshot(db, target));
}

/**
 * For after a Note was saved: a Snapshot if backups are on and the last one is an hour old. Never
 * rejects. A failure is kept for Settings → Backup, and the next saved Note tries again.
 */
export async function takeAutomaticSnapshot(db: SqlDatabase, target: BackupTarget): Promise<void> {
  // Decided in turn, so that two Notes saved together don't both find the last one too old.
  await inTurn(async () => {
    // Encrypted comes with #36. Never write a Not encrypted Snapshot in its place.
    if ((await getBackupMode(db)) !== 'plain') return;
    const now = new Date();
    if (!shouldSnapshot({ lastSnapshotAt: await getLastSnapshotAt(db), now })) return;
    try {
      await snapshot(db, target);
    } catch {
      await setSnapshotFailedAt(db, now);
      changed();
    }
  }).catch(() => {});
}

function inTurn(task: () => Promise<void>): Promise<void> {
  const run = queue.then(task);
  queue = run.catch(() => {});
  return run;
}

async function snapshot(db: SqlDatabase, target: BackupTarget): Promise<void> {
  const createdAt = new Date();
  const notebook = await exportNotebook(db);
  const file = encodeSnapshot({
    payload: encodePayload(notebook),
    createdAt,
    schemaVersion: notebook.schemaVersion,
    appVersion: nativeApplicationVersion ?? '',
  });
  const taken = (await target.listBackups()).map(({ name }) => name);
  const name = snapshotFileName(createdAt, taken);
  await target.upload(name, file);
  await setLastSnapshotAt(db, createdAt);
  // The Snapshot is safe by now. Any left over are deleted after the next one.
  await deleteOld(target, name).catch(() => {});
  changed();
}

async function deleteOld(target: BackupTarget, justTaken: string): Promise<void> {
  const stored = await target.listBackups();
  const newest = stored.find(({ name }) => name === justTaken);
  if (!newest) return;
  for (const { name } of snapshotsToDelete(stored, newest)) {
    await target.delete(name).catch(() => {});
  }
}

/** Takes the first Snapshot, then turns Not encrypted backups on. If it fails, they stay off. */
export async function turnOnPlainBackups(db: SqlDatabase, target: BackupTarget): Promise<void> {
  await takeSnapshot(db, target);
  await setBackupMode(db, 'plain');
  changed();
}
