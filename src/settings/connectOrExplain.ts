import { CloudError } from '@/backup/cloudError';
import { connectCloud } from '@/backup/place';
import type { SqlDatabase } from '@/db/tx';
import { t } from '@/i18n';

/**
 * Signs in to the owner's cloud, only after a tap that asks for it. `problem` is what to tell the
 * owner; null if they are connected, or cancelled.
 */
export async function connectOrExplain(
  db: SqlDatabase,
): Promise<{ readonly connected: boolean; readonly problem: string | null }> {
  try {
    const result = await connectCloud(db);
    return {
      connected: result === 'connected',
      problem: result === 'notAllowed' ? t('backup.google.noPermission') : null,
    };
  } catch (error) {
    const offline = error instanceof CloudError && error.problem === 'offline';
    return {
      connected: false,
      problem: t(offline ? 'backup.google.offline' : 'backup.google.failed'),
    };
  }
}
