import { toLocalDate } from '@/domain/localDate';
import { attendeeChanges, isUpcoming } from '@/domain/meetup';

import { appDeps, type RepoDeps } from './deps';
import { writeTx, type SqlDatabase } from './tx';

export interface MeetupDetails {
  readonly startsAt: Date;
  readonly place: string | null;
  /** In the order picked, which is the order of the Combined brief and the after prompt. */
  readonly friendIds: readonly string[];
}

export interface Meetup {
  readonly id: string;
  readonly startsAt: Date;
  readonly place: string | null;
  readonly friends: readonly { readonly id: string; readonly name: string }[];
}

/** The chosen time isn't in the future, or the Meetup being edited has started or is gone. */
export class MeetupNotUpcomingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MeetupNotUpcomingError';
  }
}

interface AttendeeRow {
  id: string;
  starts_at: string;
  place: string | null;
  friend_id: string;
  name: string;
}

const SELECT_ATTENDEES = `
SELECT m.id, m.starts_at, m.place, f.id AS friend_id, f.name
FROM meetup m
JOIN meetup_friend mf ON mf.meetup_id = m.id
JOIN friend f ON f.id = mf.friend_id`;

function toMeetups(rows: readonly AttendeeRow[]): Meetup[] {
  const meetups = new Map<string, Meetup & { friends: { id: string; name: string }[] }>();
  for (const row of rows) {
    const meetup = meetups.get(row.id) ?? {
      id: row.id,
      startsAt: new Date(row.starts_at),
      place: row.place,
      friends: [],
    };
    meetup.friends.push({ id: row.friend_id, name: row.name });
    meetups.set(row.id, meetup);
  }
  return [...meetups.values()];
}

/** Meetups that haven't started, soonest first, with their Friends in the order picked. */
export function listUpcomingMeetups(db: SqlDatabase, deps: RepoDeps = appDeps): Promise<Meetup[]> {
  return listMeetupsFrom(db, deps.now());
}

/** Meetups starting at `from` or later, in the same order. */
export async function listMeetupsFrom(db: SqlDatabase, from: Date): Promise<Meetup[]> {
  const rows = await db.getAllAsync<AttendeeRow>(
    `${SELECT_ATTENDEES} WHERE m.starts_at >= ? ORDER BY m.starts_at, m.created_at, m.id, mf.position`,
    [from.toISOString()],
  );
  return toMeetups(rows);
}

export async function getMeetup(db: SqlDatabase, id: string): Promise<Meetup | null> {
  const rows = await db.getAllAsync<AttendeeRow>(
    `${SELECT_ATTENDEES} WHERE m.id = ? ORDER BY mf.position`,
    [id],
  );
  return toMeetups(rows)[0] ?? null;
}

function checkDetails({ startsAt, friendIds }: MeetupDetails, now: Date): void {
  if (friendIds.length === 0) throw new Error('A Meetup needs at least one Friend.');
  if (startsAt.getTime() <= now.getTime()) {
    throw new MeetupNotUpcomingError('A Meetup must start in the future.');
  }
}

function tidyPlace(place: string | null): string | null {
  return place?.trim().replace(/\s+/g, ' ') || null;
}

/** Saves a future Meetup and returns its id. */
export async function createMeetup(
  db: SqlDatabase,
  details: MeetupDetails,
  deps: RepoDeps = appDeps,
): Promise<string> {
  const now = deps.now();
  checkDetails(details, now);
  const id = deps.newId();
  await writeTx(db, async (tx) => {
    await tx.runAsync('INSERT INTO meetup (id, starts_at, place, created_at) VALUES (?, ?, ?, ?)', [
      id,
      details.startsAt.toISOString(),
      tidyPlace(details.place),
      now.toISOString(),
    ]);
    for (const [position, friendId] of details.friendIds.entries()) {
      await tx.runAsync(
        'INSERT INTO meetup_friend (meetup_id, friend_id, position) VALUES (?, ?, ?)',
        [id, friendId, position],
      );
    }
  });
  return id;
}

/**
 * Changes an upcoming Meetup. Only the rows of Friends who were added or removed are
 * inserted or deleted: deleting one turns that Friend's Note for this Meetup into a
 * Standalone note. Notes that stay follow the Meetup's date.
 */
export async function updateMeetup(
  db: SqlDatabase,
  id: string,
  details: MeetupDetails,
  deps: RepoDeps = appDeps,
): Promise<void> {
  const now = deps.now();
  checkDetails(details, now);
  await writeTx(db, async (tx) => {
    const stored = await tx.getFirstAsync<{ starts_at: string }>(
      'SELECT starts_at FROM meetup WHERE id = ?',
      [id],
    );
    if (!stored || !isUpcoming(new Date(stored.starts_at), now)) {
      throw new MeetupNotUpcomingError('This Meetup has started or is gone.');
    }
    const current = await tx.getAllAsync<{ friendId: string; position: number }>(
      'SELECT friend_id AS friendId, position FROM meetup_friend WHERE meetup_id = ? ORDER BY position',
      [id],
    );
    const { add, remove, move } = attendeeChanges(current, details.friendIds);
    // First, so a detached Note keeps the date it had.
    for (const friendId of remove) {
      await tx.runAsync('DELETE FROM meetup_friend WHERE meetup_id = ? AND friend_id = ?', [
        id,
        friendId,
      ]);
    }
    for (const { friendId, position } of move) {
      await tx.runAsync(
        'UPDATE meetup_friend SET position = ? WHERE meetup_id = ? AND friend_id = ?',
        [position, id, friendId],
      );
    }
    for (const { friendId, position } of add) {
      await tx.runAsync(
        'INSERT INTO meetup_friend (meetup_id, friend_id, position) VALUES (?, ?, ?)',
        [id, friendId, position],
      );
    }
    await tx.runAsync('UPDATE meetup SET starts_at = ?, place = ? WHERE id = ?', [
      details.startsAt.toISOString(),
      tidyPlace(details.place),
      id,
    ]);
    await tx.runAsync('UPDATE note SET spoke_on = ? WHERE meetup_id = ?', [
      toLocalDate(details.startsAt),
      id,
    ]);
    await tx.runAsync(
      `UPDATE draft SET spoke_on = ?
       WHERE meetup_id = ? OR note_id IN (SELECT id FROM note WHERE meetup_id = ?)`,
      [toLocalDate(details.startsAt), id, id],
    );
  });
}

/** The Friends who have a Note for this Meetup, in the order picked. */
export async function listMeetupNoteFriends(db: SqlDatabase, id: string): Promise<string[]> {
  const rows = await db.getAllAsync<{ friend_id: string }>(
    `SELECT mf.friend_id FROM meetup_friend mf
     JOIN note n ON n.meetup_id = mf.meetup_id AND n.friend_id = mf.friend_id
     WHERE mf.meetup_id = ? ORDER BY mf.position`,
    [id],
  );
  return rows.map((row) => row.friend_id);
}

/**
 * Deletes a Meetup. Its Notes stay, as Standalone notes that keep their Spoke on date
 * (ADR-0001; the schema detaches them).
 */
export async function deleteMeetup(db: SqlDatabase, id: string): Promise<void> {
  await writeTx(db, async (tx) => {
    await tx.runAsync('DELETE FROM meetup WHERE id = ?', [id]);
  });
}
