import { offeredCloud } from '@/backup/cloud';
import { isCopying } from '@/backup/cloudCopy';
import { isLooking } from '@/backup/place';
import {
  getArrivedCopy,
  getBackupPlace,
  getCloudAccount,
  getCloudProblem,
  getWaitingCopy,
} from '@/db/cloudBackup';
import type { BackupMode } from '@/db/settings';
import type { SqlDatabase } from '@/db/tx';
import { cloudKept, cloudLast, cloudWarning } from '@/domain/cloudStatus';

export type CloudState = NonNullable<Awaited<ReturnType<typeof readCloudState>>>;

/** The owner's cloud as the screens show it. Null in a build without one: then show nothing of it. */
export async function readCloudState(db: SqlDatabase, mode: BackupMode | null) {
  const cloud = offeredCloud();
  if (!cloud) return null;
  const [saved, account, arrived, waiting, trouble] = await Promise.all([
    getBackupPlace(db),
    getCloudAccount(db),
    getArrivedCopy(db),
    getWaitingCopy(db),
    getCloudProblem(db),
  ]);
  // Known at once, not only when a copy fails.
  const isOff = cloud.place === 'icloud' && saved === 'cloud' && !(await cloud.isUsable());
  const progress = {
    copying: isCopying(),
    looking: isLooking(),
    trouble: isOff ? 'accessLost' : trouble,
    arrivedAt: arrived?.at ?? null,
    waitingSince: waiting?.since ?? null,
  } as const;
  const now = new Date();
  const inUse = saved === 'cloud' && mode !== null;
  return {
    place: cloud.place,
    /** Whether backups are saved there too, while they are on. */
    chosen: saved === 'cloud',
    /** Whether the owner has ever said where backups go. */
    decided: saved !== null,
    account,
    /** The mode of the newest one there; null if none has arrived. */
    arrivedMode: arrived?.mode ?? null,
    last: cloudLast(progress),
    kept: cloudKept(progress, now),
    warning: inUse ? cloudWarning(progress, now) : null,
  };
}
