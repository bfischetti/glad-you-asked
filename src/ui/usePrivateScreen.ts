import {
  allowScreenCaptureAsync,
  disableAppSwitcherProtectionAsync,
  enableAppSwitcherProtectionAsync,
  preventScreenCaptureAsync,
} from 'expo-screen-capture';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

const KEY = 'recovery-phrase';

/** Best effort: failing to hide the words must not stop the owner from writing them down. */
const ignore = () => {};

/**
 * For screens that show or take the Recovery phrase: blocks screenshots, and hides the screen in
 * the app switcher. Android does both at once. iOS needs a blur of its own, and this returns
 * whether to also cover the screen, because large words can be read through a blur.
 */
export function usePrivateScreen(): boolean {
  const [covered, setCovered] = useState(false);
  useEffect(() => {
    preventScreenCaptureAsync(KEY).catch(ignore);
    return () => void allowScreenCaptureAsync(KEY).catch(ignore);
  }, []);
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    enableAppSwitcherProtectionAsync(1).catch(ignore);
    const sub = AppState.addEventListener('change', (state) => setCovered(state !== 'active'));
    return () => {
      sub.remove();
      disableAppSwitcherProtectionAsync().catch(ignore);
    };
  }, []);
  return covered;
}
