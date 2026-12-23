import { writeTx, type SqlDatabase } from './tx';

export type ReminderKind = 'before' | 'after';

export interface StoredReminder {
  readonly meetupId: string;
  readonly kind: ReminderKind;
  readonly osId: string;
  readonly firesAt: Date;
}

export async function storeReminder(db: SqlDatabase, reminder: StoredReminder): Promise<void> {
  await writeTx(db, (tx) =>
    tx.runAsync(
      `INSERT OR REPLACE INTO scheduled_notification (meetup_id, kind, os_notification_id, fires_at)
       VALUES (?, ?, ?, ?)`,
      [reminder.meetupId, reminder.kind, reminder.osId, reminder.firesAt.toISOString()],
    ),
  );
}

/** Every stored notification, with those that already fired. */
export async function listReminders(db: SqlDatabase): Promise<StoredReminder[]> {
  const rows = await db.getAllAsync<{
    id: string;
    kind: ReminderKind;
    osId: string;
    firesAt: string;
  }>(
    `SELECT meetup_id AS id, kind, os_notification_id AS osId, fires_at AS firesAt
     FROM scheduled_notification ORDER BY fires_at`,
    [],
  );
  return rows.map(({ id, kind, osId, firesAt }) => ({
    meetupId: id,
    kind,
    osId,
    firesAt: new Date(firesAt),
  }));
}

export async function forgetReminder(
  db: SqlDatabase,
  meetupId: string,
  kind: ReminderKind,
): Promise<void> {
  await writeTx(db, (tx) =>
    tx.runAsync('DELETE FROM scheduled_notification WHERE meetup_id = ? AND kind = ?', [
      meetupId,
      kind,
    ]),
  );
}

export async function forgetReminders(db: SqlDatabase, meetupId: string): Promise<void> {
  await writeTx(db, (tx) =>
    tx.runAsync('DELETE FROM scheduled_notification WHERE meetup_id = ?', [meetupId]),
  );
}

/** Before notifications still to come, for the Meetups this Friend attends. */
export async function listPendingBeforeReminders(
  db: SqlDatabase,
  friendId: string,
  now: Date,
): Promise<StoredReminder[]> {
  const rows = await db.getAllAsync<{ id: string; osId: string; firesAt: string }>(
    `SELECT sn.meetup_id AS id, sn.os_notification_id AS osId, sn.fires_at AS firesAt
     FROM scheduled_notification sn
     JOIN meetup_friend mf ON mf.meetup_id = sn.meetup_id
     WHERE mf.friend_id = ? AND sn.kind = 'before' AND sn.fires_at > ?
     ORDER BY sn.fires_at`,
    [friendId, now.toISOString()],
  );
  return rows.map(({ id, osId, firesAt }) => ({
    meetupId: id,
    kind: 'before',
    osId,
    firesAt: new Date(firesAt),
  }));
}

/** Open Follow-ups across everyone at a Meetup, Sensitive ones included. */
export async function countOpenFollowUps(db: SqlDatabase, meetupId: string): Promise<number> {
  const row = await db.getFirstAsync<{ n: number }>(
    `SELECT count(*) AS n FROM bullet b
     JOIN note n ON n.id = b.note_id
     JOIN meetup_friend mf ON mf.friend_id = n.friend_id
     WHERE mf.meetup_id = ? AND b.kind = 'followup' AND b.state = 'open'`,
    [meetupId],
  );
  return row?.n ?? 0;
}
