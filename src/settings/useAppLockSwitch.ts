import { useSQLiteContext } from 'expo-sqlite';
import { useRef, useState } from 'react';

import { t } from '@/i18n';
import { setAppLock, useAppLock } from '@/security/appLock';
import { authenticateOrExplain } from '@/security/authenticateOrExplain';

/** The App lock switch: turning it on and off both ask for a face, a fingerprint or the passcode. */
export function useAppLockSwitch() {
  const db = useSQLiteContext();
  const { enabled } = useAppLock();
  const [saveFailed, setSaveFailed] = useState(false);
  /** A ref, not state: a second tap can arrive before the prompt shows. */
  const asking = useRef(false);

  const toggle = async () => {
    if (asking.current) return;
    asking.current = true;
    try {
      const prompt = t(enabled ? 'lock.prompt.off' : 'lock.prompt.on');
      if (await authenticateOrExplain(prompt, t('lock.noPasscode.lock'))) {
        await setAppLock(db, !enabled);
      }
    } catch {
      setSaveFailed(true);
    } finally {
      asking.current = false;
    }
  };

  return { on: enabled, toggle, saveFailed, dismissSaveFailed: () => setSaveFailed(false) };
}
