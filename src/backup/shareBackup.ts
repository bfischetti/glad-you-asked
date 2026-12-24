import { shareAsync } from 'expo-sharing';

import { localBackupUri } from './localBackupTarget';

/** Opens the system's share sheet with a stored Snapshot. Resolves once it closes, shared or not. */
export function shareBackup(name: string): Promise<void> {
  // Android would guess a type from the extension, which it doesn't know. iOS ignores this one.
  return shareAsync(localBackupUri(name), { mimeType: 'application/octet-stream' });
}
