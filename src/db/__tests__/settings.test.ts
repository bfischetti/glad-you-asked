/** @jest-environment node */
import { initDatabase } from '..';
import { getNotificationTimings, setNotificationTiming } from '../settings';
import { openTestDatabase } from '../testing/node-sqlite';
import { writeTx } from '../tx';

async function notebook() {
  const { db, raw } = openTestDatabase();
  await initDatabase(db);
  return { db, raw };
}

describe('notification timings', () => {
  it('default to 2 h before and 3 h after on a fresh install', async () => {
    const { db } = await notebook();
    expect(await getNotificationTimings(db)).toEqual({ before: '2h', after: '3h' });
  });

  it('are stored one at a time', async () => {
    const { db } = await notebook();
    await setNotificationTiming(db, 'before', '3h');
    expect(await getNotificationTimings(db)).toEqual({ before: '3h', after: '3h' });
    await setNotificationTiming(db, 'after', 'nextMorning');
    expect(await getNotificationTimings(db)).toEqual({ before: '3h', after: 'nextMorning' });
  });

  it('keep the latest choice in a single row', async () => {
    const { db, raw } = await notebook();
    await setNotificationTiming(db, 'before', '1h');
    await setNotificationTiming(db, 'before', 'morning');
    expect((await getNotificationTimings(db)).before).toBe('morning');
    expect(raw.prepare('SELECT count(*) AS n FROM setting').get()).toEqual({ n: 1 });
  });

  it('survive the app starting again', async () => {
    const { db } = await notebook();
    await setNotificationTiming(db, 'before', '3h');
    await initDatabase(db);
    expect((await getNotificationTimings(db)).before).toBe('3h');
  });

  it('are kept when an unrelated transaction open at the same time rolls back', async () => {
    const { db } = await notebook();
    let fail!: (error: Error) => void;
    let opened!: () => void;
    const isOpen = new Promise<void>((resolve) => (opened = resolve));
    const unrelated = writeTx(db, () => {
      opened();
      return new Promise<void>((_, reject) => (fail = reject));
    });
    await isOpen;

    const saved = setNotificationTiming(db, 'before', '3h');
    fail(new Error('unrelated failure'));

    await expect(unrelated).rejects.toThrow('unrelated failure');
    await saved;
    expect((await getNotificationTimings(db)).before).toBe('3h');
  });

  it('fall back to the default for a value this version does not know', async () => {
    const { db, raw } = await notebook();
    await setNotificationTiming(db, 'before', '3h');
    raw.exec("UPDATE setting SET value = '5h'");
    expect((await getNotificationTimings(db)).before).toBe('2h');
  });
});
