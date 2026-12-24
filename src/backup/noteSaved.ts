import type { SqlDatabase } from '@/db/tx';

import { takeAutomaticSnapshot } from './backups';
import { localBackupTarget } from './localBackupTarget';

/**
 * Call after a Note was created or edited. Backs up in the background if it is time to: the
 * Note is already saved, so nothing waits for this and it never throws.
 */
export function noteSaved(db: SqlDatabase): void {
  void takeAutomaticSnapshot(db, localBackupTarget);
}
