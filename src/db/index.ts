import type { SQLiteDatabase } from 'expo-sqlite';

import { migrate } from './migrate';
import { migrations } from './migrations';

export const DATABASE_NAME = 'glad-you-asked.db';

/** Passed to `<SQLiteProvider onInit>`: connection settings, then migrations. */
export async function initDatabase(db: SQLiteDatabase): Promise<void> {
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  await migrate(db, migrations);
}
