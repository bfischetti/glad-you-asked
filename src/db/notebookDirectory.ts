import { requireNativeModule } from 'expo';
import { Platform } from 'react-native';

import { DATABASE_NAME } from '.';

interface NotebookStorageModule {
  prepareDirectory(databaseName: string): string;
}

/**
 * The folder for the notebook database; undefined means expo-sqlite's default.
 *
 * Notes leave the phone only as a Snapshot (ADR-0002). On iOS the default folder is in
 * Documents, which iCloud device backups include, so a native module provides one that is
 * left out. On Android `allowBackup: false` in app.json covers the whole app.
 */
export function notebookDirectory(): string | undefined {
  if (Platform.OS !== 'ios') return undefined;
  return requireNativeModule<NotebookStorageModule>('NotebookStorage').prepareDirectory(
    DATABASE_NAME,
  );
}
