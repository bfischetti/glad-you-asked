import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler } from 'react-native';

import { t } from '@/i18n';

import { confirm } from './dialogs';
import { haptic } from './haptics';

/**
 * What a sheet with a small form does: one save, removal or question at a time, an error that
 * keeps the form open, and a question before changes are lost, also with Android's back button.
 */
export function useSheetForm({
  hasChanges,
  onClose,
}: {
  readonly hasChanges: boolean;
  readonly onClose: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  /** A ref, not state: a second tap can arrive before the re-render. */
  const busy = useRef(false);

  /**
   * `work` resolves to whether the form is closing: it stays on screen for a moment, and nothing
   * may run again in it.
   */
  const run = useCallback(async (work: () => Promise<boolean>) => {
    if (busy.current) return;
    busy.current = true;
    try {
      busy.current = await work();
    } catch {
      haptic('error');
      setFailed(true);
      setSaving(false);
      busy.current = false;
    }
  }, []);

  const save = (saveIt: () => Promise<void>) =>
    void run(async () => {
      setSaving(true);
      setFailed(false);
      await saveIt();
      return true;
    });

  const removeAfter = (question: Parameters<typeof confirm>[0], removeIt: () => Promise<void>) =>
    void run(async () => {
      const agreed = await confirm(question);
      if (agreed) await removeIt();
      return agreed;
    });

  const close = useCallback(
    () =>
      void run(async () => {
        const agreed =
          !hasChanges ||
          (await confirm({
            title: t('relation.discardTitle'),
            confirmLabel: t('common.discard'),
            cancelLabel: t('relation.keepEditing'),
            destructive: true,
          }));
        if (agreed) onClose();
        return agreed;
      }),
    [hasChanges, onClose, run],
  );

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => sub.remove();
  }, [close]);

  return { saving, failed, save, removeAfter, close };
}
