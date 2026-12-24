import { useNavigation } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useRef, useState } from 'react';

import { takeSnapshotToExport } from '@/backup/backups';
import { localBackupTarget } from '@/backup/localBackupTarget';
import { shareBackup } from '@/backup/shareBackup';
import { t } from '@/i18n';
import { whenUncovered } from '@/security/appLock';
import { useSnackbar } from '@/ui/SnackbarHost';

/** Makes a fresh backup, then opens the share sheet with it. */
export function useExportBackup() {
  const db = useSQLiteContext();
  const navigation = useNavigation();
  const showSnackbar = useSnackbar();
  const [preparing, setPreparing] = useState(false);
  /** A ref, not state: a second tap can arrive before the row is disabled. */
  const started = useRef(false);

  const exportBackup = async () => {
    if (started.current) return;
    started.current = true;
    setPreparing(true);
    try {
      let name: string;
      try {
        name = await takeSnapshotToExport(db, localBackupTarget);
      } finally {
        // Not after the share sheet: the row must work again even if that never reports back.
        started.current = false;
        setPreparing(false);
      }
      // A sheet would open above the lock screen, and a backup can hold everything in the clear.
      await whenUncovered();
      // The owner may have gone on to another screen; the backup is kept either way.
      if (navigation.isFocused()) await shareBackup(name);
    } catch {
      showSnackbar(t('backup.error.make'));
    }
  };

  return { preparing, exportBackup };
}
