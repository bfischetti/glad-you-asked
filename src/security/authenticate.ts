import { authenticateAsync, getEnrolledLevelAsync, SecurityLevel } from 'expo-local-authentication';
import { Linking, Platform } from 'react-native';

/**
 * Asks for a face, a fingerprint or the phone's passcode. `noPasscode`: the phone has none, so it
 * can't ask. `refused` needs no message of ours, because the system's prompt gave one.
 */
export async function authenticate(
  promptMessage: string,
): Promise<'allowed' | 'refused' | 'noPasscode'> {
  if ((await getEnrolledLevelAsync()) === SecurityLevel.NONE) return 'noPasscode';
  return (await authenticateAsync({ promptMessage })).success ? 'allowed' : 'refused';
}

/** Where a passcode can be set. iOS only lets apps open their own page of the phone's settings. */
export async function openPasscodeSettings(): Promise<void> {
  if (Platform.OS === 'android') {
    try {
      await Linking.sendIntent('android.settings.SECURITY_SETTINGS');
      return;
    } catch {
      // Not every phone has that page.
    }
  }
  await Linking.openSettings();
}
