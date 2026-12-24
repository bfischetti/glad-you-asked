import { getRandomBytes } from 'expo-crypto';

import {
  choosePhoneOnly,
  copiesToCloud,
  forgetWaitingCopy,
  getPhoneId,
  getUnsettledFile,
  getWaitingCopy,
  setArrivedCopy,
  setCloudProblem,
  setUnsettledFile,
  type WaitingCopy,
} from '@/db/cloudBackup';
import { getBackupMode } from '@/db/settings';
import type { SqlDatabase } from '@/db/tx';
import {
  cloudFileName,
  phoneOfCloudFile,
  snapshotsToDelete,
  snapshotTimeFromName,
} from '@/domain/snapshotSchedule';

import { CloudError } from './cloudError';
import type { BackupTarget } from './target';

/** Snapshots are made on this phone; the copies go here. */
export interface CopyBetween {
  readonly phone: BackupTarget;
  readonly cloud: BackupTarget;
}

/** Not the queue of backups: a slow connection must not hold those up. */
let queue: Promise<void> = Promise.resolve();
let sending: { readonly copy: WaitingCopy; readonly abort: AbortController } | null = null;

/** Whether a copy is on its way right now. */
export const isCopying = (): boolean => sending !== null;

/**
 * Copies the Snapshot that is waiting, if there is one, to the cloud. Never rejects: the notebook
 * is safe on this phone, and what went wrong is kept for Settings → Backup.
 */
export function copyToCloud(db: SqlDatabase, between: CopyBetween): Promise<void> {
  queue = queue.then(async () => {
    try {
      await copyWaiting(db, between);
    } catch (error) {
      const problem = error instanceof CloudError ? error.problem : 'failed';
      // One that was stopped on purpose, or that nobody wants any more, isn't a problem.
      const copy = await getWaitingCopy(db);
      if (copy && (await isAllowed(db, copy))) await setCloudProblem(db, problem);
    }
  });
  queue = queue.catch(() => {});
  return queue;
}

async function copyWaiting(db: SqlDatabase, { phone, cloud }: CopyBetween): Promise<void> {
  await takeBackUnsettled(db, cloud);
  const copy = await getWaitingCopy(db);
  if (!copy) return;
  if (!(await isAllowed(db, copy))) return forgetWaitingCopy(db, copy.name);

  const file = await phone.download(copy.name);
  const phoneId = await getPhoneId(db, randomPhoneId);
  const cloudName = cloudFileName(copy.name, phoneId);
  const abort = new AbortController();
  sending = { copy, abort };
  try {
    await setUnsettledFile(db, cloudName);
    // The owner may have changed their mind meanwhile.
    if (await isAllowed(db, copy)) await cloud.upload(cloudName, file, abort.signal);
  } finally {
    sending = null;
  }
  if (!(await isAllowed(db, copy))) return takeBackUnsettled(db, cloud);

  const { name, mode } = copy;
  await setArrivedCopy(db, { name, mode, at: snapshotTimeFromName(name) ?? new Date() });
  // It has arrived. Any left over are deleted after the next one.
  await deleteOld(cloud, cloudName, phoneId).catch(() => {});
}

/** Not encrypted Snapshots may only go while that is still what the owner wants. */
async function isAllowed(db: SqlDatabase, { mode }: WaitingCopy): Promise<boolean> {
  if (!(await copiesToCloud(db))) return false;
  return mode === 'encrypted' || (await getBackupMode(db)) !== 'encrypted';
}

/** Deletes a file that was being sent when something stopped it. Nothing else goes before. */
async function takeBackUnsettled(db: SqlDatabase, cloud: BackupTarget): Promise<void> {
  const cloudName = await getUnsettledFile(db);
  if (cloudName === null) return;
  await cloud.delete(cloudName);
  await setUnsettledFile(db, null);
}

/** Only this phone's own: another's may be the last copy of its notebook. */
async function deleteOld(cloud: BackupTarget, justSent: string, phoneId: string): Promise<void> {
  const own = (await cloud.listBackups()).filter(
    ({ name }) => phoneOfCloudFile(name)?.phone === phoneId,
  );
  const newest = own.find(({ name }) => name === justSent);
  if (!newest) return;
  for (const { name } of snapshotsToDelete(own, newest)) await cloud.delete(name).catch(() => {});
}

/** Call once backups are Encrypted: a Not encrypted copy still on its way is stopped and taken back. */
export async function stopPlainCopy(db: SqlDatabase, between: CopyBetween): Promise<void> {
  if (sending?.copy.mode === 'plain') sending.abort.abort();
  await copyToCloud(db, between);
}

/**
 * From now on backups stay on this phone. Stops a copy on its way and tries to take it back, so
 * call it before signing out. Those that have arrived are kept.
 */
export async function stopCopying(db: SqlDatabase, between: CopyBetween): Promise<void> {
  await choosePhoneOnly(db);
  sending?.abort.abort();
  await copyToCloud(db, between);
}

const randomPhoneId = () =>
  Array.from(getRandomBytes(4), (byte) => byte.toString(16).padStart(2, '0')).join('');
