/** @jest-environment node */
import { openTestDatabase } from '../testing/node-sqlite';
import { writeTx, type SqlDatabase, type Tx } from '../tx';

const tick = () => new Promise((resolve) => setTimeout(resolve, 5));

/**
 * Like a device: every statement completes on a later macrotask, one at a time in
 * the order issued (expo-sqlite queues native calls on one connection).
 */
function deviceLike(db: SqlDatabase): SqlDatabase {
  let queue = Promise.resolve();
  const later = <T>(run: () => Promise<T>): Promise<T> => {
    const result = queue.then(() => new Promise<void>((r) => setTimeout(r, 0))).then(run);
    queue = result.then(
      () => {},
      () => {},
    );
    return result;
  };
  const slow: SqlDatabase = {
    execAsync: (source) => later(() => db.execAsync(source)),
    getFirstAsync: <T>(source: string, params: Parameters<SqlDatabase['getAllAsync']>[1] = []) =>
      later(() => db.getFirstAsync<T>(source, params)),
    getAllAsync: (source, params) => later(() => db.getAllAsync(source, params)),
    runAsync: (source, params) => later(() => db.runAsync(source, params)),
    // Same shape as expo-sqlite's withTransactionAsync, on the slowed statements.
    async withTransactionAsync(task) {
      try {
        await slow.execAsync('BEGIN');
        await task();
        await slow.execAsync('COMMIT');
      } catch (error) {
        try {
          await slow.execAsync('ROLLBACK');
        } catch {
          // keep the original error
        }
        throw error;
      }
    },
  };
  return slow;
}

async function setup() {
  const { db, raw } = openTestDatabase();
  raw.exec('CREATE TABLE item (name TEXT PRIMARY KEY) STRICT');
  const names = () =>
    (raw.prepare('SELECT name FROM item ORDER BY name').all() as { name: string }[]).map(
      (r) => r.name,
    );
  return { db, raw, names };
}

describe('without writeTx (why it exists)', () => {
  it('overlapping withTransactionAsync calls undo the first transaction', async () => {
    const { db, names } = await setup();
    /* eslint-disable no-restricted-properties */
    const first = db.withTransactionAsync(async () => {
      await db.runAsync('INSERT INTO item (name) VALUES (?)', ['a']);
      await new Promise((resolve) => setTimeout(resolve, 30));
    });
    await tick(); // first has inserted 'a' and is still open
    const second = db.withTransactionAsync(async () => {
      await db.runAsync('INSERT INTO item (name) VALUES (?)', ['b']);
    });
    /* eslint-enable no-restricted-properties */

    // The second BEGIN fails, and its ROLLBACK undoes the first transaction's insert…
    await expect(second).rejects.toThrow(/within a transaction/);
    // …so the first one then has nothing to commit.
    await expect(first).rejects.toThrow(/no transaction is active/);
    expect(names()).not.toContain('a');
  });
});

describe('writeTx', () => {
  it('commits the work and returns the result', async () => {
    const { db, names } = await setup();
    const result = await writeTx(db, async (tx) => {
      await tx.runAsync('INSERT INTO item (name) VALUES (?)', ['a']);
      return 42;
    });
    expect(result).toBe(42);
    expect(names()).toEqual(['a']);
  });

  it('commits two concurrent transactions, one after the other', async () => {
    const { db, names } = await setup();
    const log: string[] = [];

    await Promise.all([
      writeTx(db, async (tx) => {
        log.push('first:start');
        await tx.runAsync('INSERT INTO item (name) VALUES (?)', ['a']);
        await tick();
        await tx.runAsync('INSERT INTO item (name) VALUES (?)', ['b']);
        log.push('first:end');
      }),
      writeTx(db, async (tx) => {
        log.push('second:start');
        await tx.runAsync('INSERT INTO item (name) VALUES (?)', ['c']);
        log.push('second:end');
      }),
    ]);

    expect(names()).toEqual(['a', 'b', 'c']);
    expect(log).toEqual(['first:start', 'first:end', 'second:start', 'second:end']);
  });

  it('rolls back only the transaction that throws', async () => {
    const { db, names } = await setup();

    const failing = writeTx(db, async (tx) => {
      await tx.runAsync('INSERT INTO item (name) VALUES (?)', ['doomed']);
      await tick();
      throw new Error('boom');
    });
    const passing = writeTx(db, async (tx) => {
      await tx.runAsync('INSERT INTO item (name) VALUES (?)', ['kept']);
    });

    await expect(failing).rejects.toThrow('boom');
    await expect(passing).resolves.toBeUndefined();
    expect(names()).toEqual(['kept']);
  });

  it.each([
    ['the test adapter', (db: SqlDatabase) => db],
    ['a device-like adapter where each statement takes a macrotask', deviceLike],
  ])(
    'saves nothing from a failed transaction, even statements still in flight (%s)',
    async (_label, wrap) => {
      const { db, names } = await setup();
      const slow = wrap(db);
      const insert = (tx: Tx, name: string) =>
        tx.runAsync('INSERT INTO item (name) VALUES (?)', [name]);

      await expect(
        writeTx(slow, (tx) =>
          Promise.all([
            (async () => {
              for (const name of ['a1', 'a2', 'a3', 'a4']) await insert(tx, name);
            })(),
            (async () => {
              await insert(tx, 'b1');
              throw new Error('boom');
            })(),
          ]),
        ),
      ).rejects.toThrow('boom');

      // Let the abandoned branch try its remaining inserts.
      await new Promise((resolve) => setTimeout(resolve, 40));
      expect(names()).toEqual([]);
    },
  );

  it('keeps going after a failed transaction', async () => {
    const { db, names } = await setup();
    await expect(
      writeTx(db, async () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    await writeTx(db, (tx) => tx.runAsync('INSERT INTO item (name) VALUES (?)', ['after']));
    expect(names()).toEqual(['after']);
  });

  it('rejects a nested writeTx with a clear error, and rolls back the outer one', async () => {
    const { db, names } = await setup();
    await expect(
      writeTx(db, async (tx) => {
        await tx.runAsync('INSERT INTO item (name) VALUES (?)', ['outer']);
        await writeTx(tx, async () => {});
      }),
    ).rejects.toThrow(/already inside a write transaction/);
    expect(names()).toEqual([]);
  });

  it('reads inside the transaction see its own writes', async () => {
    const { db } = await setup();
    const seen = await writeTx(db, async (tx) => {
      await tx.runAsync('INSERT INTO item (name) VALUES (?)', ['a']);
      return tx.getAllAsync<{ name: string }>('SELECT name FROM item', []);
    });
    expect(seen).toEqual([{ name: 'a' }]);
  });

  it('refuses to use the transaction handle after it has finished', async () => {
    const { db } = await setup();
    let leaked: Parameters<Parameters<typeof writeTx>[1]>[0] | undefined;
    await writeTx(db, async (tx) => {
      leaked = tx;
    });
    await expect(leaked!.runAsync('INSERT INTO item (name) VALUES (?)', ['late'])).rejects.toThrow(
      /finished/,
    );
  });
});
