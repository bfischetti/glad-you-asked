import { migrate, type Migration, type MigrationDatabase } from '../migrate';

/** In-memory stand-in for expo-sqlite: records statements and tracks user_version. */
function fakeDatabase(initialVersion = 0) {
  const state = { userVersion: initialVersion, executed: [] as string[], inTransaction: false };
  const db: MigrationDatabase = {
    async execAsync(sql) {
      const match = /^PRAGMA user_version = (\d+)$/.exec(sql.trim());
      if (match) {
        state.userVersion = Number(match[1]);
      } else {
        state.executed.push(sql);
      }
    },
    async getFirstAsync<T>(sql: string) {
      if (sql.trim() !== 'PRAGMA user_version') throw new Error(`unexpected query: ${sql}`);
      return { user_version: state.userVersion } as T;
    },
    async withExclusiveTransactionAsync(task) {
      const snapshot = { userVersion: state.userVersion, executed: [...state.executed] };
      state.inTransaction = true;
      try {
        await task(db);
      } catch (error) {
        state.userVersion = snapshot.userVersion;
        state.executed = snapshot.executed;
        throw error;
      } finally {
        state.inTransaction = false;
      }
    },
  };
  return { db, state };
}

const sqlMigration = (version: number, sql: string): Migration => ({
  version,
  up: (db) => db.execAsync(sql),
});

describe('migrate', () => {
  it('applies every migration to a fresh database, in order, and records the version', async () => {
    const { db, state } = fakeDatabase();
    const result = await migrate(db, [sqlMigration(1, 'one'), sqlMigration(2, 'two')]);

    expect(state.executed).toEqual(['one', 'two']);
    expect(state.userVersion).toBe(2);
    expect(result).toEqual({ from: 0, to: 2, applied: [1, 2] });
  });

  it('runs each migration inside a transaction', async () => {
    const { db, state } = fakeDatabase();
    const seen: boolean[] = [];
    const probe: Migration = {
      version: 1,
      up: async () => {
        seen.push(state.inTransaction);
      },
    };

    await migrate(db, [probe]);
    expect(seen).toEqual([true]);
    expect(state.inTransaction).toBe(false);
  });

  it('only applies migrations newer than the current version', async () => {
    const { db, state } = fakeDatabase(1);
    await migrate(db, [sqlMigration(1, 'one'), sqlMigration(2, 'two')]);

    expect(state.executed).toEqual(['two']);
    expect(state.userVersion).toBe(2);
  });

  it('does nothing when the database is up to date', async () => {
    const { db, state } = fakeDatabase(2);
    const result = await migrate(db, [sqlMigration(1, 'one'), sqlMigration(2, 'two')]);

    expect(state.executed).toEqual([]);
    expect(result.applied).toEqual([]);
  });

  it('keeps the last good version when a migration fails', async () => {
    const { db, state } = fakeDatabase();
    const failing: Migration = {
      version: 2,
      up: async (txn) => {
        await txn.execAsync('partial');
        throw new Error('boom');
      },
    };

    await expect(migrate(db, [sqlMigration(1, 'one'), failing])).rejects.toThrow('boom');
    expect(state.userVersion).toBe(1);
    expect(state.executed).toEqual(['one']);
  });

  it('rejects a database newer than the app knows about', async () => {
    const { db } = fakeDatabase(3);
    await expect(migrate(db, [sqlMigration(1, 'one')])).rejects.toThrow(/newer/);
  });

  it.each([
    ['not starting at 1', [sqlMigration(2, 'two')]],
    ['with a gap', [sqlMigration(1, 'one'), sqlMigration(3, 'three')]],
    ['out of order', [sqlMigration(2, 'two'), sqlMigration(1, 'one')]],
  ])('rejects a migration list %s', async (_label, migrations) => {
    const { db, state } = fakeDatabase();
    await expect(migrate(db, migrations)).rejects.toThrow(/migrations/i);
    expect(state.executed).toEqual([]);
  });
});
