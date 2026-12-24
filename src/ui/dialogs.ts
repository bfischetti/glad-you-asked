import { ActionSheetIOS, Alert } from 'react-native';

import { t } from '@/i18n';

import { isLocked, whenUncovered } from '@/security/appLock';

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
 * Asks in the native dialog. False when cancelled or dismissed. While locked none opens, and one
 * that was open can only be cancelled, in case App lock couldn't hide it.
 */
export async function confirm(options: ConfirmOptions): Promise<boolean> {
  await whenUncovered();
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

/**
 * Asks which of two ways to go on, as `confirm` does. Null for neither: dismissed with Android's
 * Back, or locked meanwhile.
 */
export async function chooseBetween({
  title,
  message,
  first,
  second,
}: {
  title: string;
  message: string;
  /** The buttons. */
  first: string;
  second: string;
}): Promise<'first' | 'second' | null> {
  await whenUncovered();
  const answer = await new Promise<'first' | 'second' | null>((resolve) =>
    Alert.alert(
      title,
      message,
      [
        { text: second, onPress: () => resolve('second') },
        { text: first, onPress: () => resolve('first') },
      ],
      { cancelable: true, onDismiss: () => resolve(null) },
    ),
  );
  return isLocked() ? null : answer;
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
