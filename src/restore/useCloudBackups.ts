import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';

import { offeredCloud, type Cloud, type CloudPlace } from '@/backup/cloud';
import { thisPhoneId } from '@/backup/cloudCopy';
import { CloudError } from '@/backup/cloudError';
import { getCloudAccount } from '@/db/cloudBackup';
import type { SqlDatabase } from '@/db/tx';
import { readCloudFileName } from '@/domain/snapshotSchedule';

import type { RestorableBackup } from './useRestorableBackups';

export interface CloudBackup extends RestorableBackup {
  /** Its name on this phone, if this phone made it. */
  readonly ownName: string | null;
}

/** `connect`: signing in comes first, and only a tap may start that. */
type Found = 'connect' | 'looking' | 'failed' | readonly CloudBackup[];

/** The Snapshots in the owner's cloud, of all their phones, newest first. Null without a cloud. */
export function useCloudBackups(): {
  readonly place: CloudPlace;
  readonly found: Found;
  readonly look: () => void;
} | null {
  const db = useSQLiteContext();
  const [cloud] = useState(offeredCloud);
  const [found, setFound] = useState<Found>('looking');
  const read = useCallback(() => {
    if (cloud) void list(db, cloud).then(setFound);
  }, [cloud, db]);
  useEffect(read, [read]);
  if (!cloud) return null;
  return {
    place: cloud.place,
    found,
    look: () => {
      setFound('looking');
      read();
    },
  };
}

/** Never rejects. */
async function list(db: SqlDatabase, cloud: Cloud): Promise<Found> {
  try {
    if ((await getCloudAccount(db)) === null) return 'connect';
    const phone = await thisPhoneId(db);
    return (await cloud.target.listBackups())
      .map(({ name, createdAt }) => {
        const file = readCloudFileName(name);
        return {
          name,
          createdAt,
          mode: file?.mode ?? null,
          ownName: file?.phone === phone ? file.name : null,
        };
      })
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  } catch (error) {
    return error instanceof CloudError && error.problem === 'accessLost' ? 'connect' : 'failed';
  }
}
