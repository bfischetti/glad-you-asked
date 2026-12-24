import type { BriefBullet, BriefNote } from '@/domain/brief';
import type { BulletState } from '@/domain/tags';

import { followUpsChanged } from './followUpChanges';
import { writeTx, type SqlDatabase } from './tx';

interface NoteRow {
  id: string;
  spoke_on: string;
  written_at: string;
  place: string | null;
}

interface BulletRow {
  id: string;
  note_id: string;
  position: number;
  text: string;
  kind: string | null;
  state: string | null;
  done_at: string | null;
}

/** Every Note of a Friend with its Bullets, as `assembleBrief` takes them. Unordered Notes. */
export async function listBriefNotes(db: SqlDatabase, friendId: string): Promise<BriefNote[]> {
  const notes = await db.getAllAsync<NoteRow>(
    `SELECT n.id, n.spoke_on, n.written_at, m.place
     FROM note n LEFT JOIN meetup m ON m.id = n.meetup_id
     WHERE n.friend_id = ?`,
    [friendId],
  );
  const bullets = await db.getAllAsync<BulletRow>(
    `SELECT b.id, b.note_id, b.position, b.text, b.kind, b.state, b.done_at
     FROM bullet b JOIN note n ON n.id = b.note_id
     WHERE n.friend_id = ? ORDER BY b.note_id, b.position`,
    [friendId],
  );
  const byNote = new Map<string, BriefBullet[]>(notes.map(({ id }) => [id, []]));
  for (const row of bullets) byNote.get(row.note_id)?.push(toBullet(row));
  return notes.map((row) => ({
    id: row.id,
    spokeOn: row.spoke_on,
    writtenAt: row.written_at,
    place: row.place,
    bullets: byNote.get(row.id) ?? [],
  }));
}

function toBullet({ id, position, text, kind, state, done_at }: BulletRow): BriefBullet {
  // The table's CHECKs allow only the combinations BulletState lists.
  return { id, position, text, ...({ kind, state, doneAt: done_at } as BulletState) };
}

/** Ticks a Follow-up or Situation (Done at `doneAt`), or with `null` makes it Open again. */
export async function setBulletDone(
  db: SqlDatabase,
  bulletId: string,
  doneAt: Date | null,
): Promise<void> {
  const friendId = await writeTx(db, async (tx) => {
    const { changes } = await tx.runAsync(
      'UPDATE bullet SET state = ?, done_at = ? WHERE id = ? AND kind IS NOT NULL',
      [doneAt ? 'done' : 'open', doneAt?.toISOString() ?? null, bulletId],
    );
    if (changes === 0) throw new Error(`No Follow-up or Situation with id ${bulletId}.`);
    const note = await tx.getFirstAsync<{ friend_id: string }>(
      'SELECT n.friend_id FROM note n JOIN bullet b ON b.note_id = n.id WHERE b.id = ?',
      [bulletId],
    );
    return note?.friend_id;
  });
  if (friendId !== undefined) followUpsChanged(friendId);
}
