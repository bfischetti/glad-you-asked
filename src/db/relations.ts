import { tidyText } from '@/domain/tidyText';

import { appDeps, type RepoDeps } from './deps';
import { writeTx, type SqlDatabase } from './tx';

/** Someone in a Friend's life. Never linked to a Friend. */
export interface Relation {
  readonly id: string;
  readonly name: string;
  /** How they relate, e.g. "daughter". */
  readonly relation: string | null;
  readonly note: string | null;
}

/** As typed; an empty relation or note is stored as none. */
export interface RelationDetails {
  readonly name: string;
  readonly relation: string;
  readonly note: string;
}

function toStore({
  name,
  relation,
  note,
}: RelationDetails): [string, string | null, string | null] {
  const tidy = tidyText(name);
  if (tidy === '') throw new Error('A Relation needs a name.');
  return [tidy, tidyText(relation) || null, tidyText(note) || null];
}

/** A Friend's Relations in the order added. */
export function listRelations(db: SqlDatabase, friendId: string): Promise<Relation[]> {
  return db.getAllAsync<Relation>(
    'SELECT id, name, relation, note FROM relation WHERE friend_id = ? ORDER BY position',
    [friendId],
  );
}

export function getRelation(db: SqlDatabase, id: string): Promise<Relation | null> {
  return db.getFirstAsync<Relation>('SELECT id, name, relation, note FROM relation WHERE id = ?', [
    id,
  ]);
}

/** Adds it after the Friend's other Relations. Returns its id. */
export async function addRelation(
  db: SqlDatabase,
  friendId: string,
  details: RelationDetails,
  deps: RepoDeps = appDeps,
): Promise<string> {
  const values = toStore(details);
  const id = deps.newId();
  await writeTx(db, (tx) =>
    tx.runAsync(
      `INSERT INTO relation (id, friend_id, name, relation, note, position, created_at)
       VALUES (?, ?, ?, ?, ?,
         (SELECT coalesce(max(position) + 1, 0) FROM relation WHERE friend_id = ?), ?)`,
      [id, friendId, ...values, friendId, deps.now().toISOString()],
    ),
  );
  return id;
}

export async function updateRelation(
  db: SqlDatabase,
  id: string,
  details: RelationDetails,
): Promise<void> {
  const values = toStore(details);
  const { changes } = await writeTx(db, (tx) =>
    tx.runAsync('UPDATE relation SET name = ?, relation = ?, note = ? WHERE id = ?', [
      ...values,
      id,
    ]),
  );
  if (changes === 0) throw new Error(`Relation no longer exists: ${id}`);
}

/** Does nothing if it is already gone. */
export async function removeRelation(db: SqlDatabase, id: string): Promise<void> {
  await writeTx(db, (tx) => tx.runAsync('DELETE FROM relation WHERE id = ?', [id]));
}
