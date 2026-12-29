import {
  bulletsToSave,
  isAllowedSpokeOn,
  updatedBullets,
  type EditedBullet,
} from '@/domain/capture';
import { toLocalDate, type LocalDate } from '@/domain/localDate';
import type { BulletState } from '@/domain/tags';

import { appDeps, type RepoDeps } from './deps';
import { removeDraftIn } from './drafts';
import { followUpsChanged } from './followUpChanges';
import { writeTx, type SqlDatabase, type Tx } from './tx';

export interface NewStandaloneNote {
  readonly friendId: string;
  readonly spokeOn: LocalDate;
  /** Bullet texts as typed, in order; empty ones are dropped. */
  readonly bullets: readonly string[];
  /** Goes away with the save. If that fails, it stays. */
  readonly draftId?: string;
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
  return insertNote(db, { ...note, meetupId: null }, async () => note.spokeOn, deps);
}

export interface NewMeetupNote {
  readonly meetupId: string;
  /** One of the Meetup's Friends, without a Note for it yet. */
  readonly friendId: string;
  readonly bullets: readonly string[];
  readonly draftId?: string;
}

/** Like `saveStandaloneNote`, for a Note that belongs to a Meetup and takes its date. */
export async function saveMeetupNote(
  db: SqlDatabase,
  note: NewMeetupNote,
  deps: RepoDeps = appDeps,
): Promise<string | null> {
  const { meetupId, friendId } = note;
  const meetupDate = async (tx: Tx) => {
    const meetup = await tx.getFirstAsync<{ starts_at: string }>(
      `SELECT m.starts_at FROM meetup m JOIN meetup_friend mf ON mf.meetup_id = m.id
       WHERE m.id = ? AND mf.friend_id = ?`,
      [meetupId, friendId],
    );
    if (!meetup) throw new Error(`Friend is not at the Meetup: ${friendId}, ${meetupId}`);
    return toLocalDate(new Date(meetup.starts_at));
  };
  return insertNote(db, note, meetupDate, deps);
}

async function insertNote(
  db: SqlDatabase,
  {
    friendId,
    meetupId,
    bullets: texts,
    draftId,
  }: Omit<NewMeetupNote, 'meetupId'> & { readonly meetupId: string | null },
  spokeOnDate: (tx: Tx) => Promise<LocalDate>,
  deps: RepoDeps,
): Promise<string | null> {
  const now = deps.now();
  const bullets = bulletsToSave(texts);
  if (bullets.length === 0) {
    if (draftId !== undefined) await writeTx(db, (tx) => removeDraftIn(tx, draftId));
    return null;
  }

  const noteId = deps.newId();
  const stamp = now.toISOString();
  await writeTx(db, async (tx) => {
    const spokeOn = await spokeOnDate(tx);
    assertSpokeOn(spokeOn, now);
    await tx.runAsync(
      `INSERT INTO note (id, friend_id, meetup_id, spoke_on, written_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [noteId, friendId, meetupId, spokeOn, stamp, stamp],
    );
    for (const bullet of bullets) {
      const bulletId = deps.newId();
      await tx.runAsync(
        `INSERT INTO bullet (id, note_id, position, text, kind, state, done_at)
         VALUES (?, ?, ?, ?, ?, ?, NULL)`,
        [bulletId, noteId, bullet.position, bullet.text, bullet.kind, bullet.state],
      );
      await insertTags(tx, bulletId, bullet.tags);
    }
    await removeDraftIn(tx, draftId);
  });
  followUpsChanged(friendId);
  return noteId;
}

function assertSpokeOn(spokeOn: LocalDate, now: Date): void {
  if (!isAllowedSpokeOn(spokeOn, toLocalDate(now))) {
    throw new Error(`Spoke on can't be in the future or invalid: ${spokeOn}`);
  }
}

async function insertTags(tx: Tx, bulletId: string, tags: readonly string[]): Promise<void> {
  for (const tag of tags) {
    await tx.runAsync('INSERT INTO bullet_tag (bullet_id, tag) VALUES (?, ?)', [bulletId, tag]);
  }
}

/** A Note as the editor opens it. */
export interface NoteToEdit {
  readonly id: string;
  readonly friendId: string;
  readonly spokeOn: LocalDate;
  /** False when it belongs to a Meetup, which then owns the Spoke on date. */
  readonly standalone: boolean;
  readonly bullets: readonly {
    readonly id: string;
    readonly text: string;
    readonly done: boolean;
  }[];
}

interface NoteRow {
  friend_id: string;
  meetup_id: string | null;
  spoke_on: string;
}

const selectNote = 'SELECT friend_id, meetup_id, spoke_on FROM note WHERE id = ?';

export async function getNote(db: SqlDatabase, noteId: string): Promise<NoteToEdit | null> {
  const row = await db.getFirstAsync<NoteRow>(selectNote, [noteId]);
  if (!row) return null;
  const bullets = await db.getAllAsync<{ id: string; text: string; state: string | null }>(
    'SELECT id, text, state FROM bullet WHERE note_id = ? ORDER BY position',
    [noteId],
  );
  return {
    id: noteId,
    friendId: row.friend_id,
    spokeOn: row.spoke_on,
    standalone: row.meetup_id === null,
    bullets: bullets.map(({ id, text, state }) => ({ id, text, done: state === 'done' })),
  };
}

/** The Notes already written for a Meetup, at most one per Friend. */
export async function listMeetupNotes(db: SqlDatabase, meetupId: string): Promise<NoteToEdit[]> {
  const rows = await db.getAllAsync<{ id: string }>('SELECT id FROM note WHERE meetup_id = ?', [
    meetupId,
  ]);
  const notes = await Promise.all(rows.map(({ id }) => getNote(db, id)));
  return notes.filter((note) => note !== null);
}

export interface NoteChanges {
  /** Ignored for a Note that belongs to a Meetup. */
  readonly spokeOn: LocalDate;
  /** At least one with text: a Note is only ever deleted with `deleteNote`. */
  readonly bullets: readonly EditedBullet[];
  readonly draftId?: string;
}

/** Saves an edited Note: Bullets left out are removed, those without an id are new. */
export async function updateNote(
  db: SqlDatabase,
  noteId: string,
  changes: NoteChanges,
  deps: RepoDeps = appDeps,
): Promise<void> {
  const now = deps.now();
  const friendId = await writeTx(db, async (tx) => {
    const note = await tx.getFirstAsync<NoteRow>(selectNote, [noteId]);
    if (!note) throw new Error(`Note no longer exists: ${noteId}`);
    const spokeOn = note.meetup_id === null ? changes.spokeOn : note.spoke_on;
    // An unchanged date is fine even if travelling west made it "tomorrow".
    if (spokeOn !== note.spoke_on) assertSpokeOn(spokeOn, now);

    const stored = await tx.getAllAsync<BulletState & { id: string }>(
      'SELECT id, kind, state, done_at AS doneAt FROM bullet WHERE note_id = ?',
      [noteId],
    );
    const { bullets, removedIds } = updatedBullets(stored, changes.bullets);
    if (bullets.length === 0) throw new Error('An edited Note has no Bullets');

    await tx.runAsync('UPDATE note SET spoke_on = ?, updated_at = ? WHERE id = ?', [
      spokeOn,
      now.toISOString(),
      noteId,
    ]);
    for (const id of removedIds) await tx.runAsync('DELETE FROM bullet WHERE id = ?', [id]);
    for (const bullet of bullets) {
      const { position, text, kind, state, doneAt } = bullet;
      const id = bullet.id ?? deps.newId();
      if (bullet.id === null) {
        await tx.runAsync(
          `INSERT INTO bullet (id, note_id, position, text, kind, state, done_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [id, noteId, position, text, kind, state, doneAt],
        );
      } else {
        await tx.runAsync(
          'UPDATE bullet SET position = ?, text = ?, kind = ?, state = ?, done_at = ? WHERE id = ?',
          [position, text, kind, state, doneAt, id],
        );
        await tx.runAsync('DELETE FROM bullet_tag WHERE bullet_id = ?', [id]);
      }
      await insertTags(tx, id, bullet.tags);
    }
    await removeDraftIn(tx, changes.draftId);
    return note.friend_id;
  });
  followUpsChanged(friendId);
}

/** Deletes a Note with its Bullets, for good. Does nothing if it is already gone. */
export async function deleteNote(db: SqlDatabase, noteId: string): Promise<void> {
  const friendId = await writeTx(db, async (tx) => {
    const note = await tx.getFirstAsync<NoteRow>(selectNote, [noteId]);
    await tx.runAsync('DELETE FROM note WHERE id = ?', [noteId]);
    return note?.friend_id ?? null;
  });
  if (friendId !== null) followUpsChanged(friendId);
}
