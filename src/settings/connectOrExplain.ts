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
    const why = error instanceof CloudError ? error.problem : 'failed';
    // Only on an iPhone: Google's sign-in is what gives access.
    if (why === 'accessLost') return { connected: false, problem: t('backup.place.icloudOff') };
    return {
      connected: false,
      problem: t(why === 'offline' ? 'backup.google.offline' : 'backup.google.failed'),
    };
  }
}
