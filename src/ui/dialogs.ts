import { ActionSheetIOS, Alert, Platform } from 'react-native';

import { t } from '@/i18n';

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

/** Asks in the native dialog. False when cancelled or dismissed. */
export function confirm({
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

/** Actions on `title`: an action sheet on iOS; on Android a dialog, which holds at most two. */
export function showMenu(title: string, items: readonly MenuItem[]): void {
  if (Platform.OS === 'ios') {
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title,
        options: [...items.map(({ label }) => label), t('common.cancel')],
        cancelButtonIndex: items.length,
        destructiveButtonIndex: items.flatMap(({ destructive }, i) => (destructive ? [i] : [])),
      },
      (index) => items[index]?.onPress(),
    );
  } else {
    // Android's dialog holds three buttons, Cancel included.
    Alert.alert(
      title,
      undefined,
      [
        { text: t('common.cancel'), style: 'cancel' },
        ...items.map(({ label, onPress }) => ({ text: label, onPress })),
      ],
      { cancelable: true },
    );
  }
}
