/**
 * Versioned schema migrations, tracked with SQLite's `PRAGMA user_version`.
 *
 * The runner depends only on the small `MigrationDatabase` interface (a subset of
 * expo-sqlite's `SQLiteDatabase`) so it can be unit-tested without native code.
 */

export interface MigrationDatabase {
  execAsync(source: string): Promise<void>;
  getFirstAsync<T>(source: string): Promise<T | null>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
}

export interface Migration {
  /** Schema version this migration produces. Versions start at 1 and have no gaps. */
  version: number;
  up(db: MigrationDatabase): Promise<void>;
}

export interface MigrationResult {
  from: number;
  to: number;
  applied: number[];
}

function assertContiguous(migrations: readonly Migration[]): void {
  migrations.forEach((migration, index) => {
    if (migration.version !== index + 1) {
      throw new Error(
        `Invalid migrations: expected version ${index + 1} at position ${index}, found ${migration.version}`,
      );
    }
  });
}

async function readVersion(db: MigrationDatabase): Promise<number> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  return row?.user_version ?? 0;
}

/** Whether the notebook is being created right now, rather than one that is just empty. */
export async function isNewNotebook(db: MigrationDatabase): Promise<boolean> {
  return (await readVersion(db)) === 0;
}

/**
 * Brings the database up to the latest version. Each migration runs in its own
 * transaction together with the version bump, so a failure leaves the database
 * at the last version that fully applied.
 *
 * Migrations run on the app's one connection (`withTransactionAsync`, not
 * `withExclusiveTransactionAsync`, which opens a second connection without
 * `foreign_keys`), so foreign keys are enforced inside them. Nothing else queries
 * the database while `initDatabase` runs, so no other statement can join the
 * transaction.
 */
export async function migrate(
  db: MigrationDatabase,
  migrations: readonly Migration[],
): Promise<MigrationResult> {
  assertContiguous(migrations);

  const from = await readVersion(db);
  const latest = migrations.length;
  if (from > latest) {
    throw new Error(`Database schema version ${from} is newer than this app supports (${latest}).`);
  }

  const applied: number[] = [];
  for (const migration of migrations.slice(from)) {
    await db.withTransactionAsync(async () => {
      await migration.up(db);
      await db.execAsync(`PRAGMA user_version = ${migration.version}`);
    });
    applied.push(migration.version);
  }

  return { from, to: latest, applied };
}
