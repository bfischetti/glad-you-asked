import { getDocumentAsync } from 'expo-document-picker';
import { File } from 'expo-file-system';

import { SnapshotError } from '@/domain/snapshot';

/** Far beyond any notebook. A film would fill the phone's memory before it could be checked. */
const MAX_BYTES = 100 * 1024 * 1024;

/**
 * Lets the owner pick any file with the phone's picker; null if they cancel. Any, because some
 * apps change or hide the type of a file.
 */
export async function pickBackupFile(): Promise<Uint8Array | null> {
  const { assets } = await getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  const [picked] = assets ?? [];
  if (!picked) return null;
  const copy = new File(picked.uri);
  try {
    if (copy.size > MAX_BYTES) throw new SnapshotError('NotASnapshot');
    return await copy.bytes();
  } finally {
    // The picker's copy may be a notebook that anyone can read.
    try {
      copy.delete();
    } catch {
      // The phone clears this folder by itself.
    }
  }
}
