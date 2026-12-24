import { useEffect, useRef, useState } from 'react';

import { t } from '@/i18n';
import { haptic } from '@/ui/haptics';
import { useSnackbar } from '@/ui/SnackbarHost';

type TurnOn = () => Promise<void>;

/**
 * Turning backups on, with its spinner and "Try again". `onDone` leaves the screen; it isn't
 * called if the owner has already left.
 */
export function useTurnOnBackups(onDone: () => void) {
  const showSnackbar = useSnackbar();
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');
  /** A ref, not state: a second tap can arrive before a dialog or the spinner shows. */
  const started = useRef(false);
  const lastTry = useRef<TurnOn | null>(null);
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);

  /** `prepare` can ask the owner first; null means not to go on. */
  const start = async (prepare: () => Promise<TurnOn | null>) => {
    if (started.current) return;
    started.current = true;
    try {
      const turnOn = await prepare();
      if (!turnOn) return;
      lastTry.current = turnOn;
      setState('busy');
      await turnOn();
    } catch {
      haptic('error');
      setState('failed');
      return;
    } finally {
      started.current = false;
    }
    haptic('success');
    showSnackbar(t('snackbar.backupsOn'));
    if (open.current) onDone();
  };

  return { state, start, retry: () => void start(async () => lastTry.current) };
}
