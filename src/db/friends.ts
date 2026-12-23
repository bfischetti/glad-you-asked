import { lastInTouch } from '@/domain/lastInTouch';
import type { LocalDate } from '@/domain/localDate';
import { tidyText } from '@/domain/tidyText';

import { appDeps, type RepoDeps } from './deps';
import { writeTx, type SqlDatabase } from './tx';

/** A Friend as lists and search need it. */
export interface FriendListItem {
  readonly id: string;
  readonly name: string;
  readonly archived: boolean;
  readonly lastInTouch: LocalDate | null;
  /** Whether the Friend has any Note (Standalone or from a Meetup). */
  readonly hasNotes: boolean;
}

interface FriendRow {
  id: string;
  name: string;
  archived: number;
  has_notes: number;
  latest_standalone: string | null;
  latest_past_meetup: string | null;
}

const SELECT_FRIENDS = `
SELECT
  f.id,
  f.name,
  f.archived_at IS NOT NULL AS archived,
  EXISTS (SELECT 1 FROM note n WHERE n.friend_id = f.id) AS has_notes,
  (SELECT max(n.spoke_on) FROM note n
    WHERE n.friend_id = f.id AND n.meetup_id IS NULL) AS latest_standalone,
  (SELECT max(m.starts_at) FROM meetup_friend mf JOIN meetup m ON m.id = mf.meetup_id
    WHERE mf.friend_id = f.id AND m.starts_at < ?) AS latest_past_meetup
FROM friend f`;

function toItem(row: FriendRow, now: Date): FriendListItem {
  return {
    id: row.id,
    name: row.name,
    archived: row.archived === 1,
    hasNotes: row.has_notes === 1,
    lastInTouch: lastInTouch({
      attendedMeetupStarts: row.latest_past_meetup ? [new Date(row.latest_past_meetup)] : [],
      standaloneNoteSpokeOn: row.latest_standalone ? [row.latest_standalone] : [],
      now,
    }),
  };
}

/** Every Friend, Archived ones included (marked), with Last in touch. Unordered. */
export async function listFriends(
  db: SqlDatabase,
  deps: RepoDeps = appDeps,
): Promise<FriendListItem[]> {
  const now = deps.now();
  const rows = await db.getAllAsync<FriendRow>(SELECT_FRIENDS, [now.toISOString()]);
  return rows.map((row) => toItem(row, now));
}

export async function getFriend(
  db: SqlDatabase,
  id: string,
  deps: RepoDeps = appDeps,
): Promise<FriendListItem | null> {
  const now = deps.now();
  const row = await db.getFirstAsync<FriendRow>(`${SELECT_FRIENDS} WHERE f.id = ?`, [
    now.toISOString(),
    id,
  ]);
  return row ? toItem(row, now) : null;
}

/** Creates a Friend. Two Friends may share a name. */
export async function addFriend(
  db: SqlDatabase,
  name: string,
  deps: RepoDeps = appDeps,
): Promise<FriendListItem> {
  const tidy = tidyText(name);
  if (tidy === '') throw new Error('A Friend needs a name.');
  const id = deps.newId();
  await writeTx(db, (tx) =>
    tx.runAsync('INSERT INTO friend (id, name, created_at) VALUES (?, ?, ?)', [
      id,
      tidy,
      deps.now().toISOString(),
    ]),
  );
  return { id, name: tidy, archived: false, lastInTouch: null, hasNotes: false };
}

/** Another Friend may have the name; they stay two Friends. */
export async function renameFriend(db: SqlDatabase, id: string, name: string): Promise<void> {
  const tidy = tidyText(name);
  if (tidy === '') throw new Error('A Friend needs a name.');
  await writeTx(db, async (tx) => {
    const { changes } = await tx.runAsync('UPDATE friend SET name = ? WHERE id = ?', [tidy, id]);
    if (changes === 0) throw new Error('This Friend is gone.');
  });
}

/** Hides a Friend from home and search. Their Notes, Relations and Meetups stay as they are. */
export async function archiveFriend(
  db: SqlDatabase,
  id: string,
  deps: RepoDeps = appDeps,
): Promise<void> {
  await writeTx(db, (tx) =>
    tx.runAsync('UPDATE friend SET archived_at = ? WHERE id = ?', [deps.now().toISOString(), id]),
  );
}

export async function unarchiveFriend(db: SqlDatabase, id: string): Promise<void> {
  await writeTx(db, (tx) => tx.runAsync('UPDATE friend SET archived_at = NULL WHERE id = ?', [id]));
}
