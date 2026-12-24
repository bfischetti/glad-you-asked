import { AppState, type NativeEventSubscription } from 'react-native';

import {
  getArrivedCopy,
  getBackupPlace,
  getCloudAccount,
  getCloudProblem,
  setBackupPlace,
  setCloudAccount,
} from '@/db/cloudBackup';
import type { SqlDatabase } from '@/db/tx';

import { backupsChanged } from './changes';
import { offeredCloud, type CloudConnection } from './cloud';
import { copyToCloud, isCopying, lookForArrived } from './cloudCopy';
import { CloudError } from './cloudError';
import type { BackupTarget } from './target';

/**
 * Connects to the owner's cloud, which may open a sign-in: only after a tap that asks for it.
 * Rejects with a `CloudError`. Doesn't choose it for backups.
 */
export async function connectCloud(db: SqlDatabase): Promise<CloudConnection['result']> {
  const cloud = offeredCloud();
  if (!cloud) throw new CloudError('failed', 'not in this build');
  const connection = await cloud.connect();
  if (connection.result === 'connected') {
    await setCloudAccount(db, connection.email);
    // Before anything is said about what is there.
    await within(LOOK_MS, lookAfterSignIn(db));
  }
  return connection.result;
}

let looks = 0;

/** Whether it is still finding out what is there, after signing in. That can outlast the sign-in. */
export const isLooking = (): boolean => looks > 0;

async function lookAfterSignIn(db: SqlDatabase): Promise<void> {
  looks += 1;
  backupsChanged();
  await lookForArrived(db);
  looks -= 1;
  backupsChanged();
}

/**
 * From now on backups are saved on this phone only, and it signs out. Those in the cloud are kept.
 * Resolves to whether there are any.
 */
export async function saveToPhoneOnly(db: SqlDatabase, phone: BackupTarget): Promise<boolean> {
  await setBackupPlace(db, 'phone');
  backupsChanged();
  // Also where there is no account to sign out of.
  void copyToCloud(db, phone);
  await signOutIfUnused(db, phone);
  return (await getArrivedCopy(db)) !== null;
}

/** Looking goes on after this, but the owner doesn't wait for it any longer. */
const LOOK_MS = 5000;

async function within(ms: number, work: Promise<void>): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([work, new Promise((resolve) => (timer = setTimeout(resolve, ms)))]);
  clearTimeout(timer);
}

/** Signing out needs no connection, so a slow one may hold it up only this long. */
const TAKE_BACK_MS = 5000;

/** Signs out of a cloud that isn't chosen for backups, as after only looking there. Never rejects. */
export async function signOutIfUnused(db: SqlDatabase, phone: BackupTarget): Promise<void> {
  try {
    if (!offeredCloud() || !(await isUnused(db))) return;
    // While still signed in: takes back a copy that was on its way.
    await within(TAKE_BACK_MS, copyToCloud(db, phone));
    // It may have been chosen meanwhile.
    if (!(await isUnused(db))) return;
    await offeredCloud()?.disconnect();
    await setCloudAccount(db, null);
    backupsChanged();
  } catch {
    // Still signed in, and Settings → Backup says so. Tried again when the app starts.
  }
}

const isUnused = async (db: SqlDatabase) =>
  (await getCloudAccount(db)) !== null && (await getBackupPlace(db)) !== 'cloud';

const RETRY_MS = 60_000;
let foreground: NativeEventSubscription | null = null;
let retry: ReturnType<typeof setInterval> | undefined;

/**
 * Called when the notebook opens. Copies what is waiting now and each time the app comes back.
 * While it is open, tries again every minute if there was no connection.
 */
export function startCopying(db: SqlDatabase, phone: BackupTarget): void {
  foreground?.remove();
  clearInterval(retry);
  if (!offeredCloud()) return;
  const catchUp = async () => {
    await copyToCloud(db, phone);
    // Asking iCloud costs nothing, and the owner may have changed the account or emptied it.
    if (offeredCloud()?.sendsLater && (await getBackupPlace(db)) === 'cloud') {
      await lookForArrived(db);
    }
  };
  const inBackground = () => void catchUp().catch(() => {});
  void signOutIfUnused(db, phone).then(inBackground);
  foreground = AppState.addEventListener('change', (state) => {
    if (state === 'active') inBackground();
  });
  const tryAgain = async () => {
    if (AppState.currentState !== 'active' || isCopying()) return;
    const problem = await getCloudProblem(db);
    if (problem === 'offline' || problem === 'failed') await copyToCloud(db, phone);
  };
  retry = setInterval(() => void tryAgain().catch(() => {}), RETRY_MS);
}
