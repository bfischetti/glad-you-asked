import { t } from '@/i18n';
import { confirm } from '@/ui/dialogs';

import { authenticate, openPasscodeSettings } from './authenticate';

/**
 * Asks for a face, a fingerprint or the phone's passcode. If the phone has no passcode, says
 * `whyPasscode` and offers the phone's settings. Resolves to whether the owner may go on.
 */
export async function authenticateOrExplain(prompt: string, whyPasscode: string): Promise<boolean> {
  const answer = await authenticate(prompt);
  if (answer !== 'noPasscode') return answer === 'allowed';
  const agreed = await confirm({
    title: t('lock.noPasscode.title'),
    message: whyPasscode,
    confirmLabel: t('settings.openPhoneSettings'),
  });
  if (agreed) await openPasscodeSettings();
  return false;
}
