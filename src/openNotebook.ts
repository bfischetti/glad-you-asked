import { dropUnfinishedPhrase } from '@/backup/backups';
import { startCopying } from '@/backup/place';
import { localBackupTarget } from '@/backup/localBackupTarget';
import { deleteAllPhrases } from '@/backup/phraseStore';
import { initDatabase } from '@/db';
import { isNewNotebook } from '@/db/migrate';
import type { SqlDatabase } from '@/db/tx';
import { checkFirstLaunch } from '@/firstLaunch';
import { startReminders } from '@/notifications/reminders';
import { loadAppLock } from '@/security/appLock';

/** Runs once each time the app starts, before any screen. */
export async function openNotebook(db: SqlDatabase): Promise<void> {
  // The iOS Keychain outlives the app: a Recovery phrase may be left from before it was deleted.
  // Only for a notebook that is being created. One that is just empty may already have backups.
  // If this fails, the phrase still can't be used, as a new notebook has no slot in use.
  if (await isNewNotebook(db)) await deleteAllPhrases().catch(() => {});
  await initDatabase(db);
  // If this fails the notebook doesn't open: better than opening it unlocked.
  await loadAppLock(db);
  // If it can't tell, Home is the safe one: it never offers to replace anything.
  await checkFirstLaunch(db).catch(() => {});
  startReminders(db);
  void dropUnfinishedPhrase(db, localBackupTarget);
  startCopying(db, localBackupTarget);
}
