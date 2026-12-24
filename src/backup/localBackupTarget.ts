import { Directory, File, Paths } from 'expo-file-system';

import { notebookDirectory } from '@/db/notebookDirectory';
import { snapshotTimeFromName } from '@/domain/snapshotSchedule';

import type { BackupTarget } from './target';

const PARTIAL = 'incoming.partial';

/**
 * Beside the notebook on iOS, in the folder left out of the phone's own backups: a Not encrypted
 * Snapshot must not leave the phone that way. On Android `allowBackup: false` covers all folders.
 */
function folder(): Directory {
  const notebook = notebookDirectory();
  const parent = notebook === undefined ? Paths.document : encodeURI(`file://${notebook}`);
  return new Directory(parent, 'Backups');
}

/** Where a stored Snapshot is on this phone. */
export const localBackupUri = (name: string): string => new File(folder(), name).uri;

/** Snapshots in the app's own files on this phone. They go when the app is deleted. */
export const localBackupTarget: BackupTarget = {
  async upload(name, file) {
    const backups = folder();
    backups.create({ intermediates: true, idempotent: true });
    // Written under another name first, in case the app is killed or the phone is full.
    const partial = new File(backups, PARTIAL);
    await partial.write(file);
    if (partial.size !== file.length) throw new Error('Snapshot was not written whole');
    await partial.move(new File(backups, name));
  },

  async listBackups() {
    const backups = folder();
    if (!backups.exists) return [];
    return backups.list().flatMap(({ name }) => {
      const createdAt = snapshotTimeFromName(name);
      return createdAt ? [{ name, createdAt }] : [];
    });
  },

  download: (name) => new File(folder(), name).bytes(),

  async delete(name) {
    new File(folder(), name).delete();
  },
};
