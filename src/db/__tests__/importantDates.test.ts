/** @jest-environment node */
import { initDatabase } from '..';
import type { RepoDeps } from '../deps';
import { addFriend, archiveFriend, deleteFriend, renameFriend, unarchiveFriend } from '../friends';
import {
  addImportantDate,
  listActiveImportantDates,
  listImportantDates,
  removeImportantDate,
  updateImportantDate,
  type ImportantDateDetails,
} from '../importantDates';
import { openTestDatabase } from '../testing/node-sqlite';

const birthday: ImportantDateDetails = {
  kind: 'birthday',
  label: null,
  month: 3,
  day: 14,
  year: 1992,
};
const job: ImportantDateDetails = {
  kind: 'other',
  label: 'Started new job',
  month: 9,
  day: 2,
  year: null,
};

async function notebook() {
  const { db } = openTestDatabase();
  await initDatabase(db);
  let n = 0;
  const deps: RepoDeps = { now: () => new Date(2026, 11, 23), newId: () => `id-${++n}` };
  const ana = (await addFriend(db, 'Ana', deps)).id;
  const ben = (await addFriend(db, 'Ben', deps)).id;
  return { db, deps, ana, ben };
}

it('keeps any number for each Friend, two Birthdays too', async () => {
  const { db, deps, ana, ben } = await notebook();
  const first = await addImportantDate(db, ana, birthday, deps);
  const second = await addImportantDate(db, ana, { ...job, label: '  Started \n new job ' }, deps);
  await addImportantDate(db, ana, birthday, deps);
  const dates = await listImportantDates(db, ana);
  expect(dates).toHaveLength(3);
  expect(dates).toContainEqual({ id: first, ...birthday });
  expect(dates).toContainEqual({ id: second, ...job });
  expect(await listImportantDates(db, ben)).toEqual([]);
});

it('changes one, also from a Birthday into another, and removes it', async () => {
  const { db, deps, ana } = await notebook();
  const id = await addImportantDate(db, ana, birthday, deps);
  await updateImportantDate(db, id, job);
  expect(await listImportantDates(db, ana)).toEqual([{ id, ...job }]);
  // A label left over from the form isn't kept.
  await updateImportantDate(db, id, { ...birthday, label: 'Old label' });
  expect(await listImportantDates(db, ana)).toEqual([{ id, ...birthday }]);
  await removeImportantDate(db, id);
  await removeImportantDate(db, id);
  expect(await listImportantDates(db, ana)).toEqual([]);
  await expect(updateImportantDate(db, id, job)).rejects.toThrow(/no longer exists/);
});

it('refuses an empty label and a day that is not in that year', async () => {
  const { db, deps, ana } = await notebook();
  await expect(addImportantDate(db, ana, { ...job, label: ' ' }, deps)).rejects.toThrow(/label/);
  await expect(
    addImportantDate(db, ana, { ...birthday, month: 2, day: 29, year: 1990 }, deps),
  ).rejects.toThrow(/No such day/);
  expect(await listImportantDates(db, ana)).toEqual([]);
});

it('leaves out those of Archived friends until they are back, and has the name of now', async () => {
  const { db, deps, ana, ben } = await notebook();
  await addImportantDate(db, ana, birthday, deps);
  const id = await addImportantDate(db, ben, job, deps);
  await archiveFriend(db, ana, deps);
  await renameFriend(db, ben, 'Benno');
  expect(await listActiveImportantDates(db)).toEqual([
    { id, ...job, friend: { id: ben, name: 'Benno' } },
  ]);
  await unarchiveFriend(db, ana);
  expect(await listActiveImportantDates(db)).toHaveLength(2);
});

it('goes with its Friend', async () => {
  const { db, deps, ana, ben } = await notebook();
  await addImportantDate(db, ana, birthday, deps);
  await addImportantDate(db, ben, job, deps);
  await deleteFriend(db, ana);
  expect(await listImportantDates(db, ana)).toEqual([]);
  expect(await listImportantDates(db, ben)).toHaveLength(1);
});
