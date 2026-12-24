import { Directory, File, Paths } from 'expo-file-system';

import { notebookDirectory } from '@/db/notebookDirectory';
import { snapshotTimeFromName } from '@/domain/snapshotSchedule';

import type { BackupTarget } from './target';

const BACKUPS = 'Backups';
const PARTIAL = 'incoming.partial';

/**
 * Beside the notebook on iOS, in the folder left out of the phone's own backups: a Not encrypted
 * Snapshot must not leave the phone that way. On Android `allowBackup: false` covers all folders.
 */
function folder(called: string): Directory {
  const notebook = notebookDirectory();
  const parent = notebook === undefined ? Paths.document : encodeURI(`file://${notebook}`);
  return new Directory(parent, called);
}

/** Where a stored Snapshot is on this phone. */
export const localBackupUri = (name: string): string => new File(folder(BACKUPS), name).uri;

/** Snapshots in one of the app's own folders on this phone. They go when the app is deleted. */
export const folderBackupTarget = (called: string): BackupTarget => ({
  async upload(name, file) {
    const backups = folder(called);
    backups.create({ intermediates: true, idempotent: true });
    // Written under another name first, in case the app is killed or the phone is full.
    const partial = new File(backups, PARTIAL);
    await partial.write(file);
    if (partial.size !== file.length) throw new Error('Snapshot was not written whole');
    await partial.move(new File(backups, name));
  },

  async listBackups() {
    const backups = folder(called);
    if (!backups.exists) return [];
    return backups.list().flatMap(({ name }) => {
      const createdAt = snapshotTimeFromName(name);
      return createdAt ? [{ name, createdAt }] : [];
    });
  },

  download: (name) => new File(folder(called), name).bytes(),

  async delete(name) {
    new File(folder(called), name).delete();
  },
});

export const localBackupTarget = folderBackupTarget(BACKUPS);
