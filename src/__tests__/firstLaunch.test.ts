/** @jest-environment node */
import { deleteAllPhrases } from '@/backup/phraseStore';
import { initDatabase } from '@/db';
import { addFriend, deleteFriend } from '@/db/friends';
import { isEmptyNotebook } from '@/db/notebook';
import { isFirstLaunchDone, setUnfinishedPhrase, switchToNewPhrase } from '@/db/settings';
import { openTestDatabase } from '@/db/testing/node-sqlite';
import { checkFirstLaunch, finishFirstLaunch } from '@/firstLaunch';

jest.mock('@/backup/phraseStore', () => ({ deleteAllPhrases: jest.fn(async () => {}) }));
beforeEach(() => jest.clearAllMocks());

const deps = { now: () => new Date(2026, 11, 23), newId: () => 'f-1' };
const notebook = async () => {
  const { db } = openTestDatabase();
  await initDatabase(db);
  return db;
};

it('comes back each time until the owner gets started', async () => {
  const db = await notebook();
  await checkFirstLaunch(db);
  expect(await isFirstLaunchDone(db)).toBe(false);
  await finishFirstLaunch(db);
  expect(await isFirstLaunchDone(db)).toBe(true);
});

it('is never for someone who already had Friends, even once they are deleted', async () => {
  const db = await notebook();
  await addFriend(db, 'Martín', deps);
  await checkFirstLaunch(db);
  await deleteFriend(db, 'f-1');
  expect(await isEmptyNotebook(db)).toBe(true);
  expect(await isFirstLaunchDone(db)).toBe(true);
});

describe('a Recovery phrase left on the iPhone by a deleted app', () => {
  it('is cleared on Get started, not before', async () => {
    const db = await notebook();
    await checkFirstLaunch(db);
    expect(deleteAllPhrases).not.toHaveBeenCalled();
    await finishFirstLaunch(db);
    expect(deleteAllPhrases).toHaveBeenCalledTimes(1);
  });

  it('does not keep the owner out when it cannot be cleared', async () => {
    const db = await notebook();
    jest.mocked(deleteAllPhrases).mockRejectedValueOnce(new Error('keychain'));
    await finishFirstLaunch(db);
    expect(await isFirstLaunchDone(db)).toBe(true);
  });

  // The screen can come back if the answer could not be stored, and the notebook is still empty.
  it.each(['in use', 'being set up'])('is not mistaken for one that is %s', async (state) => {
    const db = await notebook();
    await setUnfinishedPhrase(db, { slot: 'a', snapshotName: null });
    if (state === 'in use') await switchToNewPhrase(db, { slot: 'a', snapshotAt: deps.now() });
    await finishFirstLaunch(db);
    expect(deleteAllPhrases).not.toHaveBeenCalled();
  });
});
