import { getRandomBytes } from 'expo-crypto';

import {
  forgetWaitingCopy,
  getBackupPlace,
  getPhoneId,
  getUnsettledFile,
  getWaitingCopy,
  noteArrivedCopy,
  setArrivedCopy,
  setCloudProblem,
  setUnsettledFile,
  setWaitingCopy,
  type WaitingCopy,
} from '@/db/cloudBackup';
import { getBackupMode, type BackupMode } from '@/db/settings';
import type { SqlDatabase } from '@/db/tx';
import {
  cloudFileName,
  readCloudFileName,
  snapshotsToDelete,
  snapshotTimeFromName,
} from '@/domain/snapshotSchedule';

import { backupsChanged } from './changes';
import { offeredCloud, type Cloud } from './cloud';
import { CloudError } from './cloudError';
import type { BackupTarget } from './target';

/** Not the queue of backups: a slow connection must not hold those up. */
let queue: Promise<void> = Promise.resolve();
let sending: { readonly copy: WaitingCopy; readonly abort: AbortController } | null = null;

/** Whether a copy is on its way right now. */
export const isCopying = (): boolean => sending !== null;

/** Call with each new Snapshot, once the mode it was made in counts. It goes only if the owner chose that. */
export async function copyNewSnapshot(
  db: SqlDatabase,
  phone: BackupTarget,
  snapshot: { readonly name: string; readonly mode: BackupMode; readonly at: Date },
): Promise<void> {
  if (offeredCloud() && (await getBackupPlace(db)) === 'cloud') await setWaitingCopy(db, snapshot);
  void copyToCloud(db, phone);
}

/**
 * Copies the Snapshot that is waiting, if there is one, from this phone to the owner's cloud. Also
 * stops and takes back one that may no longer go, so call it after the mode or place changed. Never
 * rejects: the notebook is safe on this phone, and what went wrong is kept for Settings → Backup.
 */
export async function copyToCloud(db: SqlDatabase, phone: BackupTarget): Promise<void> {
  const cloud = offeredCloud();
  if (!cloud) return;
  const current = sending;
  if (current && !(await isAllowed(db, current.copy).catch(() => false))) current.abort.abort();
  queue = queue
    .then(async () => {
      try {
        await copyWaiting(db, phone, cloud);
      } catch (error) {
        const problem = error instanceof CloudError ? error.problem : 'failed';
        // One that was stopped on purpose, or that nobody wants any more, isn't a problem.
        const copy = await getWaitingCopy(db);
        if (copy && (await isAllowed(db, copy))) await setCloudProblem(db, problem);
      }
    })
    .catch(() => {})
    .then(backupsChanged);
  await queue;
}

/**
 * Looks in the cloud for the newest Snapshot this phone has there: after signing in it isn't known
 * any more, or it may be another account. Never rejects. If it can't look, what was known stays.
 */
export async function lookForArrived(db: SqlDatabase): Promise<void> {
  const cloud = offeredCloud()?.target;
  if (!cloud) return;
  queue = queue
    .then(async () => {
      const [phoneId, unsettled] = [await thisPhoneId(db), await getUnsettledFile(db)];
      const own = (await cloud.listBackups()).flatMap(({ name, createdAt, arrived = true }) => {
        const file = readCloudFileName(name);
        // One that may still be taken back doesn't count.
        if (file?.phone !== phoneId || !arrived || name === unsettled) return [];
        return [{ at: createdAt, mode: file.mode }];
      });
      own.sort((a, b) => b.at.getTime() - a.at.getTime());
      await noteArrivedCopy(db, own[0] ?? null);
    })
    .catch(() => {})
    .then(backupsChanged);
  await queue;
}

async function copyWaiting(db: SqlDatabase, phone: BackupTarget, cloud: Cloud): Promise<void> {
  const { target, sendsLater } = cloud;
  const phoneId = await thisPhoneId(db);
  const copy = await getWaitingCopy(db);
  const cloudName = copy && cloudFileName(copy.name, phoneId, copy.mode);
  const allowed = copy !== null && (await isAllowed(db, copy));
  /** It is there already, and the system is still sending it. */
  const onItsWay = sendsLater && allowed && (await getUnsettledFile(db)) === cloudName;
  if (!onItsWay) await takeBackUnsettled(db, target);
  if (!copy || !cloudName) return;
  if (!allowed) return forgetWaitingCopy(db, copy.name);

  const file = await phone.download(copy.name);
  const abort = new AbortController();
  sending = { copy, abort };
  // Only looking how it goes, every minute, isn't worth showing.
  if (!onItsWay) backupsChanged();
  try {
    await setUnsettledFile(db, cloudName);
    // The owner may have changed their mind meanwhile.
    if (await isAllowed(db, copy)) await target.upload(cloudName, file, abort.signal);
  } finally {
    sending = null;
  }
  if (!(await isAllowed(db, copy))) return takeBackUnsettled(db, target);

  const { name, mode } = copy;
  await setArrivedCopy(db, { name, mode, at: snapshotTimeFromName(name) ?? new Date() });
  // It has arrived. Any left over are deleted after the next one.
  await deleteOld(target, cloudName, phoneId).catch(() => {});
}

/** Only while backups are on and go there. Not encrypted ones only while that is the mode. */
async function isAllowed(db: SqlDatabase, { mode }: WaitingCopy): Promise<boolean> {
  if ((await getBackupPlace(db)) !== 'cloud') return false;
  const now = await getBackupMode(db);
  return now !== null && (mode === 'encrypted' || now === 'plain');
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
    ({ name }) => readCloudFileName(name)?.phone === phoneId,
  );
  const newest = own.find(({ name }) => name === justSent);
  if (!newest) return;
  for (const { name } of snapshotsToDelete(own, newest)) await cloud.delete(name).catch(() => {});
}

/** What tells this install's files in the cloud from those of the owner's other phones. */
export const thisPhoneId = (db: SqlDatabase): Promise<string> => getPhoneId(db, randomPhoneId);

const randomPhoneId = () =>
  Array.from(getRandomBytes(4), (byte) => byte.toString(16).padStart(2, '0')).join('');
