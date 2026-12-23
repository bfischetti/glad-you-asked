/// <reference types="node" />
import { DatabaseSync } from 'node:sqlite';

import type { MigrationDatabase } from '../migrate';

/**
 * Test only. A real in-memory SQLite (Node's built-in `node:sqlite`) behind the same async
 * interface the app uses with expo-sqlite. `raw` is the synchronous handle, used by
 * tests to arrange rows and assert on them.
 */
export function openTestDatabase(): { db: MigrationDatabase; raw: DatabaseSync } {
  const raw = new DatabaseSync(':memory:');
  const db: MigrationDatabase = {
    async execAsync(source) {
      raw.exec(source);
    },
    async getFirstAsync<T>(source: string) {
      return (raw.prepare(source).get() as T | undefined) ?? null;
    },
    async withTransactionAsync(task) {
      raw.exec('BEGIN');
      try {
        await task();
        raw.exec('COMMIT');
      } catch (error) {
        raw.exec('ROLLBACK');
        throw error;
      }
    },
  };
  return { db, raw };
}
