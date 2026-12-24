import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef, useState } from 'react';

import { turnOnPlainBackups } from '@/backup/backups';
import { localBackupTarget } from '@/backup/localBackupTarget';
import { t } from '@/i18n';
import { confirm } from '@/ui/dialogs';
import { haptic } from '@/ui/haptics';
import { useSnackbar } from '@/ui/SnackbarHost';

/** Turns on Not encrypted backups, after a warning, and goes back to Settings → Backup. */
export function useTurnOnPlainBackups() {
  const db = useSQLiteContext();
  const router = useRouter();
  const showSnackbar = useSnackbar();
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');
  /** A ref, not state: a second tap can arrive before the dialog or the spinner shows. */
  const started = useRef(false);
  /** The owner can leave while the first backup is made; then there is nothing to go back from. */
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);

  /** Without the warning, for "Try again" after it was accepted. */
  const turnOn = async () => {
    setState('busy');
    try {
      await turnOnPlainBackups(db, localBackupTarget);
    } catch {
      haptic('error');
      setState('failed');
      return;
    }
    haptic('success');
    showSnackbar(t('snackbar.backupsOn'));
    if (open.current) router.back();
  };

  const once = async (action: () => Promise<void>) => {
    if (started.current) return;
    started.current = true;
    await action();
    started.current = false;
  };

  const confirmAndTurnOn = () =>
    once(async () => {
      const accepted = await confirm({
        title: t('backup.plainConfirm.title'),
        message: t('backup.plainConfirm.body'),
        confirmLabel: t('backup.plainConfirm.turnOn'),
      });
      if (accepted) await turnOn();
    });

  return { state, confirmAndTurnOn, retry: () => void once(turnOn) };
}
