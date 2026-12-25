import {
  PAYLOAD_TABLES,
  type NotebookPayload,
  type PayloadRow,
  type PayloadTable,
} from '@/domain/notebookPayload';
import { SnapshotError } from '@/domain/snapshot';

import { migrations } from './migrations';
import { NOTEBOOK_SETTINGS } from './settings';
import { writeTx, type SqlDatabase, type Tx } from './tx';

/** The notebook schema of this version of the app. */
export const SCHEMA_VERSION = migrations.length;

/**
 * Every column, parents before children. Written out rather than taken from a Snapshot, whose
 * names must never end up in SQL.
 */
const COLUMNS: Readonly<Record<PayloadTable, readonly string[]>> = {
  friend: ['id', 'name', 'created_at', 'archived_at'],
  relation: ['id', 'friend_id', 'name', 'relation', 'note', 'position', 'created_at'],
  important_date: ['id', 'friend_id', 'kind', 'label', 'month', 'day', 'year', 'created_at'],
  meetup: ['id', 'starts_at', 'place', 'created_at'],
  meetup_friend: ['meetup_id', 'friend_id', 'position'],
  note: ['id', 'friend_id', 'meetup_id', 'spoke_on', 'written_at', 'updated_at'],
  bullet: ['id', 'note_id', 'position', 'text', 'kind', 'state', 'done_at'],
  bullet_tag: ['bullet_id', 'tag'],
  setting: ['key', 'value'],
};

/** Few enough for SQLite's limit on parameters, many enough to restore years of Notes quickly. */
const ROWS_PER_INSERT = 100;

const isNotebookSetting = (row: PayloadRow) => NOTEBOOK_SETTINGS.some((key) => key === row.key);

/** The whole notebook, as it is between two writes. */
export function exportNotebook(db: SqlDatabase): Promise<NotebookPayload> {
  // In a transaction only so that no write lands between two tables.
  return writeTx(db, async (tx) => {
    const tables = {} as Record<PayloadTable, readonly PayloadRow[]>;
    for (const table of PAYLOAD_TABLES) {
      // In the order they were added, so lists with ties look the same after a restore.
      const order = table === 'bullet_tag' ? 'bullet_id, tag' : 'rowid';
      const rows = await tx.getAllAsync<PayloadRow>(
        `SELECT ${COLUMNS[table].join(', ')} FROM ${table} ORDER BY ${order}`,
        [],
      );
      tables[table] = table === 'setting' ? rows.filter(isNotebookSetting) : rows;
    }
    return { schemaVersion: SCHEMA_VERSION, tables };
  });
}

/**
 * Replaces the whole notebook with one from `decodePayload`, and runs `also` in the same
 * transaction. If anything fails, nothing changes. Settings that belong to this phone
 * stay. Call `notebookRestored` afterwards, so its notifications are the restored Meetups'.
 */
export function restoreNotebook(
  db: SqlDatabase,
  payload: NotebookPayload,
  also: (tx: Tx) => Promise<void> = async () => {},
): Promise<void> {
  return writeTx(db, async (tx) => {
    if (payload.schemaVersion !== SCHEMA_VERSION) {
      throw new Error(`Not upgraded to schema version ${SCHEMA_VERSION}: ${payload.schemaVersion}`);
    }
    for (const table of [...PAYLOAD_TABLES].reverse()) {
      if (table !== 'setting') await tx.runAsync(`DELETE FROM ${table}`, []);
    }
    for (const key of NOTEBOOK_SETTINGS) {
      await tx.runAsync('DELETE FROM setting WHERE key = ?', [key]);
    }
    for (const table of PAYLOAD_TABLES) {
      const rows = payload.tables[table];
      await insertRows(tx, table, table === 'setting' ? rows.filter(isNotebookSetting) : rows);
    }
    await also(tx);
  });
}

/** No Friends, archived ones included, and no Meetups. Everything else belongs to one of those. */
export async function isEmptyNotebook(db: SqlDatabase): Promise<boolean> {
  const row = await db.getFirstAsync<{ used: number }>(
    'SELECT EXISTS (SELECT 1 FROM friend) OR EXISTS (SELECT 1 FROM meetup) AS used',
    [],
  );
  return row?.used === 0;
}

async function insertRows(tx: Tx, table: PayloadTable, rows: readonly PayloadRow[]): Promise<void> {
  const columns = COLUMNS[table];
  const placeholders = `(${columns.map(() => '?').join(', ')})`;
  for (let start = 0; start < rows.length; start += ROWS_PER_INSERT) {
    const some = rows.slice(start, start + ROWS_PER_INSERT);
    await tx.runAsync(
      `INSERT INTO ${table} (${columns.join(', ')})
       VALUES ${some.map(() => placeholders).join(', ')}`,
      some.flatMap((row) => valuesOf(row, columns)),
    );
  }
}

/** Its values in the order of `columns`. Other columns would be lost silently, so none may be. */
function valuesOf(row: PayloadRow, columns: readonly string[]) {
  if (Object.keys(row).length !== columns.length) throw new SnapshotError('Corrupt');
  return columns.map((column) => {
    const value = row[column];
    if (value === undefined) throw new SnapshotError('Corrupt');
    return value;
  });
}
