import type { EditedBullet } from '@/domain/capture';
import type { Draft, DraftContent, DraftOf } from '@/domain/draft';
import { toLocalDate, type LocalDate } from '@/domain/localDate';

import { appDeps, type RepoDeps } from './deps';
import { writeTx, type SqlDatabase, type Tx } from './tx';

interface DraftRow {
  id: string;
  friend_id: string;
  note_id: string | null;
  meetup_id: string | null;
  spoke_on: string;
  bullets: string;
  changed_at: string;
}

const COLUMNS = 'd.id, d.friend_id, d.note_id, d.meetup_id, d.spoke_on, d.changed_at';
const NEWEST_FIRST = 'ORDER BY d.changed_at DESC, d.rowid DESC';

function toDraft(row: DraftRow | null): Draft | null {
  if (!row) return null;
  return {
    id: row.id,
    friendId: row.friend_id,
    noteId: row.note_id,
    meetupId: row.meetup_id,
    spokeOn: row.spoke_on,
    bullets: JSON.parse(row.bullets) as EditedBullet[],
    changedAt: new Date(row.changed_at),
  };
}

export async function getDraft(db: SqlDatabase, id: string): Promise<Draft | null> {
  const row = await db.getFirstAsync<DraftRow>(
    `SELECT ${COLUMNS}, d.bullets FROM draft d WHERE d.id = ?`,
    [id],
  );
  return toDraft(row);
}

/** The Draft of exactly this. Of two for a Standalone note, the one changed last. */
export async function findDraft(
  db: SqlDatabase,
  { friendId, noteId, meetupId }: DraftOf,
): Promise<Draft | null> {
  const row = await db.getFirstAsync<DraftRow>(
    `SELECT ${COLUMNS}, d.bullets FROM draft d
     WHERE d.friend_id = ? AND d.note_id IS ? AND d.meetup_id IS ? ${NEWEST_FIRST}`,
    [friendId, noteId, meetupId],
  );
  return toDraft(row);
}

/** The Drafts there are of these, one at most for each. */
export async function findDrafts(db: SqlDatabase, all: readonly DraftOf[]): Promise<Draft[]> {
  const drafts = await Promise.all(all.map((of) => findDraft(db, of)));
  return drafts.filter((draft) => draft !== null);
}

/** A Draft as Home offers it: whose and what, but none of its text. */
export interface DraftListItem {
  readonly id: string;
  readonly friend: { readonly id: string; readonly name: string };
  readonly changedAt: Date;
  /** The Draft's own date. */
  readonly spokeOn: LocalDate;
  /** The date of the saved Note it edits. */
  readonly editsNoteFrom: LocalDate | null;
  readonly meetupOn: LocalDate | null;
}

/** Every Draft, also about Archived friends, changed last first. */
export async function listDrafts(db: SqlDatabase): Promise<DraftListItem[]> {
  const rows = await db.getAllAsync<
    Omit<DraftRow, 'bullets'> & {
      name: string;
      note_spoke_on: string | null;
      starts_at: string | null;
    }
  >(
    `SELECT ${COLUMNS}, f.name, n.spoke_on AS note_spoke_on, m.starts_at
     FROM draft d
     JOIN friend f ON f.id = d.friend_id
     LEFT JOIN note n ON n.id = d.note_id
     LEFT JOIN meetup m ON m.id = d.meetup_id ${NEWEST_FIRST}`,
    [],
  );
  return rows.map((row) => ({
    id: row.id,
    friend: { id: row.friend_id, name: row.name },
    changedAt: new Date(row.changed_at),
    spokeOn: row.spoke_on,
    editsNoteFrom: row.note_spoke_on,
    meetupOn: row.starts_at === null ? null : toLocalDate(new Date(row.starts_at)),
  }));
}

export async function countDrafts(db: SqlDatabase): Promise<number> {
  const row = await db.getFirstAsync<{ n: number }>('SELECT count(*) AS n FROM draft');
  return row?.n ?? 0;
}

/** Whether a saved Note has an unfinished edit. */
export async function hasUnfinishedEdit(db: SqlDatabase, noteId: string): Promise<boolean> {
  const row = await db.getFirstAsync('SELECT 1 FROM draft WHERE note_id = ?', [noteId]);
  return row !== null;
}

/** Keeps what is typed as the Draft with this id, new or not. */
export async function keepDraft(
  db: SqlDatabase,
  id: string,
  { friendId, noteId, meetupId }: DraftOf,
  { spokeOn, bullets }: DraftContent,
  deps: RepoDeps = appDeps,
): Promise<void> {
  await writeTx(db, (tx) =>
    tx.runAsync(
      `INSERT INTO draft (id, friend_id, note_id, meetup_id, spoke_on, bullets, changed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET spoke_on = excluded.spoke_on, bullets = excluded.bullets,
         changed_at = excluded.changed_at`,
      [id, friendId, noteId, meetupId, spokeOn, JSON.stringify(bullets), deps.now().toISOString()],
    ),
  );
}

/** For the transaction that saves its Note, or a crash in between would offer it again. */
export async function removeDraftIn(tx: Tx, id: string | undefined): Promise<void> {
  if (id !== undefined) await tx.runAsync('DELETE FROM draft WHERE id = ?', [id]);
}

export async function removeDraft(db: SqlDatabase, id: string): Promise<void> {
  await writeTx(db, (tx) => removeDraftIn(tx, id));
}
