import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';

import { hasRecoveryPhrase, onBackupsChanged } from '@/backup/backups';
import { localBackupTarget } from '@/backup/localBackupTarget';
import { getBackupMode, getLastSnapshotAt, getSnapshotFailedAt } from '@/db/settings';
import type { SqlDatabase } from '@/db/tx';

import { readCloudState } from './cloudState';

/** Reads on focus, and again whenever the backups change. Undefined until the first read. */
function useLive<T>(read: (db: SqlDatabase) => Promise<T>) {
  const db = useSQLiteContext();
  const [value, setValue] = useState<T | 'failed' | undefined>(undefined);
  const refresh = useCallback(
    () =>
      read(db).then(
        (next) => setValue(() => next),
        () => setValue('failed'),
      ),
    [db, read],
  );
  useFocusEffect(
    useCallback(() => {
      void refresh();
      return onBackupsChanged(() => void refresh());
    }, [refresh]),
  );
  return { value, refresh };
}

/** Whether backups are on, how and where they are saved, and if the last one failed or a phrase is stored. */
export function useBackupState() {
  return useLive(backupState);
}

async function backupState(db: SqlDatabase) {
  const [mode, failedAt, hasPhrase] = await Promise.all([
    getBackupMode(db),
    getSnapshotFailedAt(db),
    hasRecoveryPhrase(db),
  ]);
  // While backups are off nothing will try again, so an old failure says nothing.
  return {
    mode,
    hasPhrase,
    failedAt: mode === null ? null : failedAt,
    cloud: await readCloudState(db, mode),
  };
}

/** What is stored on this phone. */
export function useStoredBackups() {
  return useLive(storedBackups).value;
}

async function storedBackups(db: SqlDatabase) {
  const [lastAt, stored] = await Promise.all([
    getLastSnapshotAt(db),
    localBackupTarget.listBackups(),
  ]);
  return { lastAt, count: stored.length };
}
