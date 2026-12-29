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

/** Hides a Friend from home and search. Their Notes, Relations, Important dates and Meetups stay. */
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

interface FriendCounts {
  readonly notes: number;
  readonly importantDates: number;
  readonly upcomingMeetups: number;
  readonly drafts: number;
}

/** What the owner is told before deleting a Friend. */
export async function countBeforeDelete(
  db: SqlDatabase,
  id: string,
  deps: RepoDeps = appDeps,
): Promise<FriendCounts> {
  const row = await db.getFirstAsync<FriendCounts>(
    `SELECT
       (SELECT count(*) FROM note WHERE friend_id = ?) AS notes,
       (SELECT count(*) FROM important_date WHERE friend_id = ?) AS importantDates,
       (SELECT count(*) FROM meetup_friend mf JOIN meetup m ON m.id = mf.meetup_id
         WHERE mf.friend_id = ? AND m.starts_at >= ?) AS upcomingMeetups,
       (SELECT count(*) FROM draft WHERE friend_id = ?) AS drafts`,
    [id, id, id, deps.now().toISOString(), id],
  );
  return row ?? { notes: 0, importantDates: 0, upcomingMeetups: 0, drafts: 0 };
}

/** The Meetups a deleted Friend was in, for their notifications. */
export interface MeetupsAfterDelete {
  /** Had no one else, so they are gone too. */
  readonly deletedMeetupIds: readonly string[];
  readonly keptMeetupIds: readonly string[];
}

/**
 * Deletes a Friend for good. The schema takes their Notes, Bullets, Tags, Relations,
 * Important dates, Drafts and attendance along; Meetups left with no one go too.
 */
export function deleteFriend(db: SqlDatabase, id: string): Promise<MeetupsAfterDelete> {
  return writeTx(db, async (tx) => {
    // Before the delete: it takes along the rows that say which Meetups these are.
    const meetups = await tx.getAllAsync<{ id: string; others: number }>(
      `SELECT mf.meetup_id AS id,
         EXISTS (SELECT 1 FROM meetup_friend o
           WHERE o.meetup_id = mf.meetup_id AND o.friend_id <> mf.friend_id) AS others
       FROM meetup_friend mf WHERE mf.friend_id = ?`,
      [id],
    );
    const idsWhere = (others: number) =>
      meetups.filter((meetup) => meetup.others === others).map((meetup) => meetup.id);
    const deletedMeetupIds = idsWhere(0);
    await tx.runAsync('DELETE FROM friend WHERE id = ?', [id]);
    for (const meetupId of deletedMeetupIds) {
      await tx.runAsync('DELETE FROM meetup WHERE id = ?', [meetupId]);
    }
    return { deletedMeetupIds, keptMeetupIds: idsWhere(1) };
  });
}
