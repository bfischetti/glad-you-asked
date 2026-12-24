/** @jest-environment node */
import { initDatabase } from '@/db';
import { addFriend, deleteFriend } from '@/db/friends';
import { isEmptyNotebook } from '@/db/notebook';
import { isFirstLaunchDone } from '@/db/settings';
import { openTestDatabase } from '@/db/testing/node-sqlite';
import { checkFirstLaunch, finishFirstLaunch } from '@/firstLaunch';

const deps = { now: () => new Date(2026, 11, 23), newId: () => 'f-1' };
const notebook = async () => {
  const { db } = openTestDatabase();
  await initDatabase(db);
  return db;
};

it('asks again each time until the owner chooses', async () => {
  const db = await notebook();
  await checkFirstLaunch(db);
  expect(await isFirstLaunchDone(db)).toBe(false);
  await finishFirstLaunch(db);
  expect(await isFirstLaunchDone(db)).toBe(true);
});

it('never asks someone who already had Friends, even once they are deleted', async () => {
  const db = await notebook();
  await addFriend(db, 'Martín', deps);
  await checkFirstLaunch(db);
  await deleteFriend(db, 'f-1');
  expect(await isEmptyNotebook(db)).toBe(true);
  expect(await isFirstLaunchDone(db)).toBe(true);
});
