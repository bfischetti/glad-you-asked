import { useEffect, useRef, useState } from 'react';

import type { BackupMode } from '@/db/settings';
import { t } from '@/i18n';
import { haptic } from '@/ui/haptics';
import { useSnackbar } from '@/ui/SnackbarHost';

type TurnOn = () => Promise<void>;

/** What the owner is told, from the mode before (null while off) and the new one. */
export function backupsOnMessage(before: BackupMode | null, now: BackupMode): string {
  if (before === null) return t('snackbar.backupsOn');
  if (before === 'encrypted' && now === 'encrypted') return t('snackbar.phraseReset');
  return t(now === 'encrypted' ? 'snackbar.backupsNowEncrypted' : 'snackbar.backupsNowPlain');
}

/**
 * Turning backups on or switching mode, with its spinner and "Try again". `message` says that it
 * worked. `onDone` leaves the screen; it isn't called if the owner has already left.
 */
export function useTurnOnBackups({ message, onDone }: { message: string; onDone: () => void }) {
  const showSnackbar = useSnackbar();
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');
  /** A ref, not state: a second tap can arrive before a dialog or the spinner shows. */
  const started = useRef(false);
  /** With its message: the owner can choose the other mode before "Try again". */
  const lastTry = useRef<{ turnOn: TurnOn; message: string } | null>(null);
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);

  /** `prepare` can ask the owner first; null means not to go on. */
  const start = (prepare: () => Promise<TurnOn | null>) =>
    run(async () => {
      const turnOn = await prepare();
      return turnOn && { turnOn, message };
    });

  const run = async (prepare: () => Promise<typeof lastTry.current>) => {
    if (started.current) return;
    started.current = true;
    try {
      const next = await prepare();
      if (!next) return;
      lastTry.current = next;
      setState('busy');
      await next.turnOn();
    } catch {
      haptic('error');
      setState('failed');
      return;
    } finally {
      started.current = false;
    }
    haptic('success');
    if (lastTry.current) showSnackbar(lastTry.current.message);
    if (open.current) onDone();
  };

  return { state, start, retry: () => void run(async () => lastTry.current) };
}
