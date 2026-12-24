import { ActionSheetIOS, Alert } from 'react-native';

import { t } from '@/i18n';

import { isLocked, whenUnlocked } from '@/security/appLock';

import { haptic } from './haptics';

interface ConfirmOptions {
  title: string;
  message?: string;
  /** The verb, e.g. "Delete"; never "OK". */
  confirmLabel: string;
  /** "Cancel" when left out. */
  cancelLabel?: string;
  destructive?: boolean;
}

/**
 * Asks in the native dialog. False when cancelled or dismissed. App lock can't cover a dialog that
 * is already open on iOS, so while locked none opens, and one that was open can only be cancelled.
 */
export async function confirm(options: ConfirmOptions): Promise<boolean> {
  if (isLocked()) await whenUnlocked();
  return (await ask(options)) && !isLocked();
}

function ask({
  title,
  message,
  confirmLabel,
  cancelLabel = t('common.cancel'),
  destructive = false,
}: ConfirmOptions): Promise<boolean> {
  if (destructive) haptic('warning');
  return new Promise((resolve) =>
    Alert.alert(
      title,
      message,
      [
        { text: cancelLabel, style: 'cancel', onPress: () => resolve(false) },
        {
          text: confirmLabel,
          style: destructive ? 'destructive' : 'default',
          onPress: () => resolve(true),
        },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    ),
  );
}

export interface MenuItem {
  label: string;
  destructive?: boolean;
  onPress: () => void;
}

/** The iOS action sheet. `useMenu` picks between this and Android's menu. */
export function showActionSheet(title: string, items: readonly MenuItem[]): void {
  ActionSheetIOS.showActionSheetWithOptions(
    {
      title,
      options: [...items.map(({ label }) => label), t('common.cancel')],
      cancelButtonIndex: items.length,
      destructiveButtonIndex: items.flatMap(({ destructive }, i) => (destructive ? [i] : [])),
    },
    (index) => items[index]?.onPress(),
  );
}
