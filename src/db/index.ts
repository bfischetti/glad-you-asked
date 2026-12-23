import { migrate, type Migration, type MigrationDatabase, type MigrationResult } from './migrate';
import { migrations as allMigrations } from './migrations';

export const DATABASE_NAME = 'glad-you-asked.db';

/**
 * Settings every connection needs. `foreign_keys` is per connection and can't change
 * inside a transaction, so this runs first, and it is checked because SQLite ignores
 * the pragma silently when it can't apply it.
 *
 * The app uses one connection (from `<SQLiteProvider>`). Don't use
 * `withExclusiveTransactionAsync`: it opens a second connection without these
 * settings (ESLint rejects it). Any other connection must call this first.
 */
export async function configureConnection(db: MigrationDatabase): Promise<void> {
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const row = await db.getFirstAsync<{ foreign_keys: number }>('PRAGMA foreign_keys');
  if (row?.foreign_keys !== 1) {
    throw new Error('Could not enable foreign keys on the notebook database.');
  }
}

/** Passed to `<SQLiteProvider onInit>`: connection settings, then migrations. */
export async function initDatabase(
  db: MigrationDatabase,
  migrations: readonly Migration[] = allMigrations,
): Promise<MigrationResult> {
  await configureConnection(db);
  return migrate(db, migrations);
}
