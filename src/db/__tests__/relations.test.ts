/** @jest-environment node */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { initDatabase } from '..';
import type { RepoDeps } from '../deps';
import { addFriend } from '../friends';
import {
  addRelation,
  getRelation,
  listRelations,
  removeRelation,
  updateRelation,
} from '../relations';
import { openTestDatabase } from '../testing/node-sqlite';

let n = 0;
const deps: RepoDeps = { now: () => new Date(2026, 11, 23, 15), newId: () => `id-${++n}` };

async function notebook(path?: string) {
  const { db, raw } = openTestDatabase(path);
  await initDatabase(db);
  return { db, raw, martin: (await addFriend(db, 'Martín', deps)).id };
}
const only = (name: string) => ({ name, relation: '', note: '' });

it('stores a Relation tidied, with relation and note optional', async () => {
  const { db, martin } = await notebook();
  const sofia = { name: ' Sofía ', relation: 'daughter ', note: 'born\n2022' };
  const id = await addRelation(db, martin, sofia, deps);
  await addRelation(db, martin, { name: 'Luis', relation: ' ', note: '' }, deps);
  const stored = { id, name: 'Sofía', relation: 'daughter', note: 'born 2022' };
  expect(await listRelations(db, martin)).toEqual([
    stored,
    { id: expect.any(String), name: 'Luis', relation: null, note: null },
  ]);
  expect(await getRelation(db, id)).toEqual(stored);
  expect(await getRelation(db, 'gone')).toBeNull();
});

it('needs a name', async () => {
  const { db, martin } = await notebook();
  await expect(addRelation(db, martin, only('  '), deps)).rejects.toThrow(/name/);
  const id = await addRelation(db, martin, only('Sofía'), deps);
  await expect(updateRelation(db, id, only(''))).rejects.toThrow(/name/);
  expect(await listRelations(db, martin)).toMatchObject([{ name: 'Sofía' }]);
});

it('keeps the order added after edits and removals, for each Friend apart', async () => {
  const { db, martin } = await notebook();
  const ana = (await addFriend(db, 'Ana', deps)).id;
  const a = await addRelation(db, martin, only('A'), deps);
  const b = await addRelation(db, martin, only('B'), deps);
  await addRelation(db, ana, only('Z'), deps);
  await addRelation(db, martin, only('C'), deps);
  await removeRelation(db, b);
  await addRelation(db, martin, only('D'), deps);
  await updateRelation(db, a, only('A2'));
  expect((await listRelations(db, martin)).map(({ name }) => name)).toEqual(['A2', 'C', 'D']);
  expect((await listRelations(db, ana)).map(({ name }) => name)).toEqual(['Z']);
});

it('says so when the Relation to edit is gone; removing it again is fine', async () => {
  const { db, martin } = await notebook();
  const id = await addRelation(db, martin, only('A'), deps);
  await removeRelation(db, id);
  await removeRelation(db, id);
  await expect(updateRelation(db, id, only('A'))).rejects.toThrow(/no longer/);
});

it('is still there after a restart', async () => {
  const path = join(mkdtempSync(join(tmpdir(), 'gya-')), 'notebook.db');
  const { db, raw, martin } = await notebook(path);
  const id = await addRelation(db, martin, only('Sofía'), deps);
  await updateRelation(db, id, { name: 'Sofía', relation: 'daughter', note: '' });
  raw.close();
  const again = openTestDatabase(path);
  await initDatabase(again.db);
  expect(await listRelations(again.db, martin)).toMatchObject([{ relation: 'daughter' }]);
});
