import { SCHEMA_VERSION } from '@/db/notebook';
import { decodePayload, type NotebookPayload } from '@/domain/notebookPayload';
import { deriveSnapshotKey } from '@/domain/recoveryPhrase';
import {
  decodeSnapshot,
  readSnapshotHeader,
  SnapshotError,
  type SnapshotHeader,
} from '@/domain/snapshot';

/** Why a file can't be restored, as the owner is told. */
export type RestoreProblem = 'notBackup' | 'newer' | 'damaged' | 'open' | 'failed';

/** What the file says about itself. Throws a `SnapshotError` if this app can't restore it. */
export function checkSnapshot(file: Uint8Array): SnapshotHeader {
  const header = readSnapshotHeader(file);
  // Said now, not after 12 words.
  if (header.schemaVersion > SCHEMA_VERSION) throw new SnapshotError('UnsupportedVersion');
  return header;
}

/**
 * The notebook in a Snapshot, ready to restore; `phrase` is null for a Not encrypted one. Throws
 * a `SnapshotError`, or a `RecoveryPhraseError` if the phrase can't be a real one.
 */
export function openSnapshot(file: Uint8Array, phrase: string | null): NotebookPayload {
  const key = phrase === null ? undefined : deriveSnapshotKey(phrase);
  return decodePayload(decodeSnapshot(file, key).payload, SCHEMA_VERSION);
}

/** Before any words were asked for: a wrong phrase can't be the reason then. */
export function restoreProblem(error: unknown): RestoreProblem {
  if (!(error instanceof SnapshotError)) return 'failed';
  if (error.code === 'NotASnapshot') return 'notBackup';
  return error.code === 'UnsupportedVersion' ? 'newer' : 'damaged';
}
