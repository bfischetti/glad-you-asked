import type { SQLiteDatabase } from 'expo-sqlite';

import { migrate } from './migrate';
import { migrations } from './migrations';

export const DATABASE_NAME = 'glad-you-asked.db';

/** Passed to `<SQLiteProvider onInit>`: connection settings, then migrations. */
export async function initDatabase(db: SQLiteDatabase): Promise<void> {
  // `foreign_keys` is per connection, and it applies only to this one. expo-sqlite's
  // `withExclusiveTransactionAsync` (used by `migrate`) opens a separate connection, so
  // foreign keys and `ON DELETE CASCADE` are NOT enforced inside exclusive transactions,
  // including migrations. Code there must turn them on itself (outside a transaction,
  // where the pragma takes effect) or delete dependent rows explicitly.
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  await migrate(db, migrations);
}
