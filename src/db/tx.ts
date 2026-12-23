import type { SQLiteDatabase } from 'expo-sqlite';

import type { MigrationDatabase } from './migrate';

export type BindValue = string | number | null;

export interface RunResult {
  changes: number;
  lastInsertRowId: number;
}

/** The part of expo-sqlite's `SQLiteDatabase` that repositories use. */
export interface SqlDatabase extends MigrationDatabase {
  getFirstAsync<T>(source: string): Promise<T | null>;
  getFirstAsync<T>(source: string, params: BindValue[]): Promise<T | null>;
  getAllAsync<T>(source: string, params: BindValue[]): Promise<T[]>;
  runAsync(source: string, params: BindValue[]): Promise<RunResult>;
}

// Compile-time check that the real connection fits the interface.
const expoFits: SQLiteDatabase extends SqlDatabase ? true : never = true;
void expoFits;

const IN_TX = Symbol('writeTx');

/** The handle a write transaction runs its statements on. Valid only until it ends. */
export interface Tx {
  readonly [IN_TX]: true;
  execAsync(source: string): Promise<void>;
  getFirstAsync<T>(source: string, params?: BindValue[]): Promise<T | null>;
  getAllAsync<T>(source: string, params: BindValue[]): Promise<T[]>;
  runAsync(source: string, params: BindValue[]): Promise<RunResult>;
}

/** The end of each connection's queue: resolves when its last queued transaction settles. */
const queues = new WeakMap<SqlDatabase, Promise<void>>();

const ignore = () => {};

/**
 * Runs `fn` in a write transaction, after any write transactions already queued on
 * this connection. Every write goes through here.
 *
 * The app has one connection, and SQLite transactions can't overlap on it: a second
 * `BEGIN` fails, and expo-sqlite's `ROLLBACK` after that failure would undo the
 * *first* transaction. Queuing makes them run one at a time. A throwing `fn` rolls
 * back only its own work and rejects with its error; the queue keeps going.
 *
 * Run statements on the `tx` given to `fn`, and await every one before `fn` returns:
 * the handle closes as soon as `fn` settles, and a statement started after that is
 * rejected. Nesting is not supported:
 * `writeTx(tx, …)` rejects, and `writeTx(db, …)` from inside `fn` would wait forever
 * behind its own transaction. To compose, pass `tx` to the inner function.
 */
export function writeTx<R>(db: SqlDatabase | Tx, fn: (tx: Tx) => Promise<R>): Promise<R> {
  if (IN_TX in db) {
    return Promise.reject(
      new Error(
        'writeTx: already inside a write transaction. Run the statements on the tx you were given instead of nesting writeTx.',
      ),
    );
  }
  const run = (queues.get(db) ?? Promise.resolve()).then(() => runTransaction(db, fn));
  queues.set(db, run.then(ignore, ignore));
  return run;
}

async function runTransaction<R>(db: SqlDatabase, fn: (tx: Tx) => Promise<R>): Promise<R> {
  let open = true;
  const ensureOpen = () => {
    if (!open) {
      throw new Error(
        'writeTx: this transaction has finished; its tx handle can no longer be used.',
      );
    }
  };
  const tx: Tx = {
    [IN_TX]: true,
    async execAsync(source) {
      ensureOpen();
      return db.execAsync(source);
    },
    async getFirstAsync<T>(source: string, params?: BindValue[]) {
      ensureOpen();
      return db.getFirstAsync<T>(source, params ?? []);
    },
    async getAllAsync<T>(source: string, params: BindValue[]) {
      ensureOpen();
      return db.getAllAsync<T>(source, params);
    },
    async runAsync(source, params) {
      ensureOpen();
      return db.runAsync(source, params);
    },
  };

  let result: { value: R } | undefined;
  // The only sanctioned use outside migrations; see the ESLint rule.
  // eslint-disable-next-line no-restricted-properties
  await db.withTransactionAsync(async () => {
    try {
      result = { value: await fn(tx) };
    } finally {
      // Close the handle the moment fn settles, before COMMIT or ROLLBACK: a statement
      // fn left running (e.g. a sibling in a rejected Promise.all) must not run after
      // the ROLLBACK, outside any transaction, and be saved.
      open = false;
    }
  });
  return (result as { value: R }).value;
}
