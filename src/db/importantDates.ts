import { isRealDate, type ImportantDateKind, type YearlyDate } from '@/domain/importantDate';
import { tidyText } from '@/domain/tidyText';

import { appDeps, type RepoDeps } from './deps';
import { writeTx, type SqlDatabase } from './tx';

/** A Birthday, or one the owner named. */
export interface ImportantDateDetails extends YearlyDate {
  readonly kind: ImportantDateKind;
  /** Null for a Birthday. */
  readonly label: string | null;
}

export interface ImportantDate extends ImportantDateDetails {
  readonly id: string;
}

/** With whose it is, for Home and the reminders. */
export interface FriendsImportantDate extends ImportantDate {
  readonly friend: { readonly id: string; readonly name: string };
}

function toStore({ kind, label, month, day, year }: ImportantDateDetails) {
  const tidy = kind === 'birthday' ? null : tidyText(label ?? '');
  if (tidy === '') throw new Error('An Important date needs a label.');
  if (!isRealDate({ month, day, year })) throw new Error('No such day.');
  return [kind, tidy, month, day, year];
}

/** A Friend's Important dates, in no order: that depends on today. */
export function listImportantDates(db: SqlDatabase, friendId: string): Promise<ImportantDate[]> {
  return db.getAllAsync<ImportantDate>(
    'SELECT id, kind, label, month, day, year FROM important_date WHERE friend_id = ?',
    [friendId],
  );
}

/** Those of every Friend who isn't Archived, which are the ones on Home and with a reminder. */
export async function listActiveImportantDates(db: SqlDatabase): Promise<FriendsImportantDate[]> {
  const rows = await db.getAllAsync<ImportantDate & { friendId: string; name: string }>(
    `SELECT d.id, d.kind, d.label, d.month, d.day, d.year, f.id AS friendId, f.name
     FROM important_date d JOIN friend f ON f.id = d.friend_id
     WHERE f.archived_at IS NULL`,
    [],
  );
  return rows.map(({ friendId, name, ...date }) => ({ ...date, friend: { id: friendId, name } }));
}

/** Returns its id. */
export async function addImportantDate(
  db: SqlDatabase,
  friendId: string,
  details: ImportantDateDetails,
  deps: RepoDeps = appDeps,
): Promise<string> {
  const values = toStore(details);
  const id = deps.newId();
  await writeTx(db, (tx) =>
    tx.runAsync(
      `INSERT INTO important_date (id, friend_id, kind, label, month, day, year, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, friendId, ...values, deps.now().toISOString()],
    ),
  );
  return id;
}

export async function updateImportantDate(
  db: SqlDatabase,
  id: string,
  details: ImportantDateDetails,
): Promise<void> {
  const values = toStore(details);
  const { changes } = await writeTx(db, (tx) =>
    tx.runAsync(
      'UPDATE important_date SET kind = ?, label = ?, month = ?, day = ?, year = ? WHERE id = ?',
      [...values, id],
    ),
  );
  if (changes === 0) throw new Error(`Important date no longer exists: ${id}`);
}

/** Does nothing if it is already gone. */
export async function removeImportantDate(db: SqlDatabase, id: string): Promise<void> {
  await writeTx(db, (tx) => tx.runAsync('DELETE FROM important_date WHERE id = ?', [id]));
}
