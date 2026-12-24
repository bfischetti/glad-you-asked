import { allowScreenCaptureAsync, preventScreenCaptureAsync } from 'expo-screen-capture';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

/**
 * For screens that show or take the Recovery phrase. Returns whether to cover them, because the
 * app is on its way to the app switcher. On Android the window is marked secure instead, which
 * also blocks screenshots; iOS has no way to do that.
 */
export function usePrivateScreen(): boolean {
  const [covered, setCovered] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'android') {
      const key = 'recovery-phrase';
      preventScreenCaptureAsync(key).catch(() => {});
      return () => void allowScreenCaptureAsync(key).catch(() => {});
    }
    const sub = AppState.addEventListener('change', (state) => setCovered(state !== 'active'));
    return () => sub.remove();
  }, []);
  return covered;
}
