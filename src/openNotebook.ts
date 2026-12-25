import { dropUnfinishedPhrase } from '@/backup/backups';
import { startCopying } from '@/backup/place';
import { localBackupTarget } from '@/backup/localBackupTarget';
import { initDatabase } from '@/db';
import type { SqlDatabase } from '@/db/tx';
import { checkFirstLaunch } from '@/firstLaunch';
import { startReminders } from '@/notifications/reminders';
import { loadAppLock } from '@/security/appLock';

/** Runs once each time the app starts, before any screen. */
export async function openNotebook(db: SqlDatabase): Promise<void> {
  await initDatabase(db);
  // If this fails the notebook doesn't open: better than opening it unlocked.
  await loadAppLock(db);
  // If it can't tell, Home opens.
  await checkFirstLaunch(db).catch(() => {});
  startReminders(db);
  void dropUnfinishedPhrase(db, localBackupTarget);
  startCopying(db, localBackupTarget);
}
