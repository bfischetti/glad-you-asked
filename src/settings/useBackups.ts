import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';

import { onBackupsChanged } from '@/backup/backups';
import { localBackupTarget } from '@/backup/localBackupTarget';
import { getBackupMode, getLastSnapshotAt, getSnapshotFailedAt } from '@/db/settings';
import type { SqlDatabase } from '@/db/tx';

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

/** Whether backups are on, how they are written, and whether the last one failed. */
export function useBackupState() {
  return useLive(backupState);
}

async function backupState(db: SqlDatabase) {
  const [mode, failedAt] = await Promise.all([getBackupMode(db), getSnapshotFailedAt(db)]);
  // While backups are off nothing will try again, so an old failure says nothing.
  return { mode, failedAt: mode === null ? null : failedAt };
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
