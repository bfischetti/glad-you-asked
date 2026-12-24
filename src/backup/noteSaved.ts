import type { SqlDatabase } from '@/db/tx';

import { takeAutomaticSnapshot } from './backups';
import { localBackupTarget } from './localBackupTarget';

/**
 * Call after Notes were created or edited, once for those written in one go. Backs up in the background if it is time to: the
 * Notes are already saved, so nothing waits for this and it never throws.
 */
export function noteSaved(db: SqlDatabase): void {
  void takeAutomaticSnapshot(db, localBackupTarget);
}
