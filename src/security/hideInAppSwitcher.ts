import {
  allowScreenCaptureAsync,
  disableAppSwitcherProtectionAsync,
  enableAppSwitcherProtectionAsync,
  preventScreenCaptureAsync,
} from 'expo-screen-capture';
import { Platform } from 'react-native';

/** Best effort: failing to hide something must not stop the owner from using the app. */
const ignore = () => {};

let hiding = 0;

/**
 * Hides the app in the app switcher until the returned function is called. On Android that also
 * blocks screenshots. iOS has one blur for the whole app, so it goes when nobody needs it.
 */
export function hideInAppSwitcher(key: string): () => void {
  if (Platform.OS !== 'ios') {
    preventScreenCaptureAsync(key).catch(ignore);
    return () => void allowScreenCaptureAsync(key).catch(ignore);
  }
  if (++hiding === 1) enableAppSwitcherProtectionAsync(1).catch(ignore);
  return () => {
    if (--hiding === 0) disableAppSwitcherProtectionAsync().catch(ignore);
  };
}
