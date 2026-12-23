/// <reference types="node" />
import { DatabaseSync } from 'node:sqlite';

import type { BindValue, SqlDatabase } from '../tx';

/**
 * Test only. A real in-memory SQLite (Node's built-in `node:sqlite`) behind the same
 * async interface the app uses with expo-sqlite, including its transaction
 * behaviour: `withTransactionAsync` issues BEGIN/COMMIT/ROLLBACK on the one
 * connection, so overlapping transactions misbehave here just as on a device.
 * `raw` is the synchronous handle, used by tests to arrange rows and assert on them.
 */
/** `path` defaults to a fresh in-memory database; pass a file path to test reopening. */
export function openTestDatabase(path = ':memory:'): { db: SqlDatabase; raw: DatabaseSync } {
  const raw = new DatabaseSync(path);
  const db: SqlDatabase = {
    async execAsync(source) {
      raw.exec(source);
    },
    async getFirstAsync<T>(source: string, params: BindValue[] = []) {
      return (raw.prepare(source).get(...params) as T | undefined) ?? null;
    },
    async getAllAsync<T>(source: string, params: BindValue[]) {
      return raw.prepare(source).all(...params) as T[];
    },
    async runAsync(source, params) {
      const { changes, lastInsertRowid } = raw.prepare(source).run(...params);
      return { changes: Number(changes), lastInsertRowId: Number(lastInsertRowid) };
    },
    // Mirrors expo-sqlite's SQLiteDatabase.withTransactionAsync, BEGIN inside the try
    // included: a failed BEGIN also issues ROLLBACK.
    async withTransactionAsync(task) {
      try {
        await db.execAsync('BEGIN');
        await task();
        await db.execAsync('COMMIT');
      } catch (error) {
        try {
          await db.execAsync('ROLLBACK');
        } catch {
          // Same as expo-sqlite: keep the original error.
        }
        throw error;
      }
    },
  };
  return { db, raw };
}
