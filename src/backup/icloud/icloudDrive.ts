import { requireOptionalNativeModule } from 'expo';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import type { Cloud } from '../cloud';
import { CloudError } from '../cloudError';

import { icloudBackupTarget, type ICloudBackups } from './icloudBackupTarget';

/** `extra.icloudContainerId` in app.json. Missing until the owner has made one (#42). */
const isConfigured = (): boolean => !!Constants.expoConfig?.extra?.icloudContainerId;

/** Null on Android, and in a build without an iCloud container: then nothing may mention iCloud. */
export function icloudDrive(): Cloud | null {
  if (Platform.OS !== 'ios' || !isConfigured()) return null;
  // Also null in a build made before the module existed.
  const icloud = requireOptionalNativeModule<ICloudBackups>('ICloudBackups');
  if (!icloud) return null;
  return {
    place: 'icloud',
    target: icloudBackupTarget(icloud),
    sendsLater: true,
    isUsable: async () => icloud.isAvailable(),
    // The phone is signed in or it isn't: there is nothing to open, and no account to show.
    async connect() {
      if (!icloud.isAvailable()) throw new CloudError('accessLost', 'iCloud Drive is off');
      return { result: 'connected', email: null };
    },
    disconnect: async () => {},
  };
}
