import { bulletsToSave, isAllowedSpokeOn } from '@/domain/capture';
import { toLocalDate, type LocalDate } from '@/domain/localDate';

import { appDeps, type RepoDeps } from './deps';
import { followUpsChanged } from './followUpChanges';
import { writeTx, type SqlDatabase } from './tx';

export interface NewStandaloneNote {
  readonly friendId: string;
  readonly spokeOn: LocalDate;
  /** Bullet texts as typed, in order; empty ones are dropped. */
  readonly bullets: readonly string[];
}

/**
 * Saves a Standalone note with its Bullets and Tags. Returns the new Note's id, or
 * `null` when no Bullet has text: then nothing is saved (it counts as a skip).
 */
export async function saveStandaloneNote(
  db: SqlDatabase,
  note: NewStandaloneNote,
  deps: RepoDeps = appDeps,
): Promise<string | null> {
  const now = deps.now();
  if (!isAllowedSpokeOn(note.spokeOn, toLocalDate(now))) {
    throw new Error(`Spoke on can't be in the future or invalid: ${note.spokeOn}`);
  }
  const bullets = bulletsToSave(note.bullets);
  if (bullets.length === 0) return null;

  const noteId = deps.newId();
  const stamp = now.toISOString();
  await writeTx(db, async (tx) => {
    await tx.runAsync(
      `INSERT INTO note (id, friend_id, meetup_id, spoke_on, written_at, updated_at)
       VALUES (?, ?, NULL, ?, ?, ?)`,
      [noteId, note.friendId, note.spokeOn, stamp, stamp],
    );
    for (const bullet of bullets) {
      const bulletId = deps.newId();
      await tx.runAsync(
        `INSERT INTO bullet (id, note_id, position, text, kind, state, done_at)
         VALUES (?, ?, ?, ?, ?, ?, NULL)`,
        [bulletId, noteId, bullet.position, bullet.text, bullet.kind, bullet.state],
      );
      for (const tag of bullet.tags) {
        await tx.runAsync('INSERT INTO bullet_tag (bullet_id, tag) VALUES (?, ?)', [bulletId, tag]);
      }
    }
  });
  followUpsChanged(note.friendId);
  return noteId;
}
