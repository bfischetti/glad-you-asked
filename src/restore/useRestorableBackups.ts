import { useEffect, useState } from 'react';

import { localBackupTarget } from '@/backup/localBackupTarget';
import { readSnapshotHeader, SnapshotError, type SnapshotHeader } from '@/domain/snapshot';

export interface RestorableBackup {
  readonly name: string;
  readonly createdAt: Date;
  /** Null for a damaged one: it is listed, and choosing it says what is wrong. */
  readonly mode: SnapshotHeader['mode'] | null;
}

/** The Snapshots on this phone, newest first. Undefined until they are read; none if that fails. */
export function useRestorableBackups(): readonly RestorableBackup[] | undefined {
  const [backups, setBackups] = useState<readonly RestorableBackup[]>();
  useEffect(() => {
    list().then(setBackups, () => setBackups([]));
  }, []);
  return backups;
}

async function list(): Promise<RestorableBackup[]> {
  const stored = await localBackupTarget.listBackups();
  stored.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const backups: RestorableBackup[] = [];
  for (const { name, createdAt } of stored) {
    const mode = await localBackupTarget
      .download(name)
      .then(modeOf, () => null)
      .catch(() => null);
    backups.push({ name, createdAt, mode });
  }
  return backups;
}

function modeOf(file: Uint8Array): SnapshotHeader['mode'] {
  try {
    return readSnapshotHeader(file).mode;
  } catch (error) {
    // Can't be restored any more, but it is an encrypted one.
    if (error instanceof SnapshotError && error.code === 'OldEncryptedVersion') return 'encrypted';
    throw error;
  }
}
