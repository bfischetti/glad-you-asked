import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

export type HapticIntent = 'success' | 'error' | 'selection';

/**
 * A short vibration for a moment in DESIGN.md §8. Follows the phone's own setting, and is
 * silent where it isn't available.
 */
export function haptic(intent: HapticIntent): void {
  play(intent).catch(() => {});
}

async function play(intent: HapticIntent): Promise<void> {
  if (Platform.OS === 'android') {
    // The other calls run the vibrator directly, even with touch feedback turned off.
    await Haptics.performAndroidHapticsAsync(
      {
        success: Haptics.AndroidHaptics.Confirm,
        error: Haptics.AndroidHaptics.Reject,
        selection: Haptics.AndroidHaptics.Clock_Tick,
      }[intent],
    );
  } else if (intent === 'selection') {
    await Haptics.selectionAsync();
  } else {
    await Haptics.notificationAsync(
      intent === 'success'
        ? Haptics.NotificationFeedbackType.Success
        : Haptics.NotificationFeedbackType.Error,
    );
  }
}
