/** @jest-environment node */
import { initDatabase } from '..';
import type { RepoDeps } from '../deps';
import { addFriend } from '../friends';
import { saveStandaloneNote } from '../notes';
import { listTagUses } from '../tags';
import { openTestDatabase } from '../testing/node-sqlite';

describe('listTagUses', () => {
  it('counts the Bullets each Tag is used in, across Friends and Notes', async () => {
    const { db } = openTestDatabase();
    await initDatabase(db);
    let n = 0;
    const deps: RepoDeps = { now: () => new Date(2026, 11, 23, 15), newId: () => `id-${++n}` };
    expect(await listTagUses(db)).toEqual([]);

    const ana = await addFriend(db, 'Ana', deps);
    const ben = await addFriend(db, 'Ben', deps);
    const save = (friendId: string, bullets: string[]) =>
      saveStandaloneNote(db, { friendId, spokeOn: '2026-12-23', bullets }, deps);
    await save(ana.id, ['New job #work', 'Likes the team #Work #work', 'Rome #followup']);
    await save(ben.id, ['Quit #work', 'Phoned #call']);

    const uses = await listTagUses(db);
    expect([...uses].sort((a, b) => a.tag.localeCompare(b.tag))).toEqual([
      { tag: 'call', uses: 1 },
      { tag: 'followup', uses: 1 },
      { tag: 'work', uses: 3 },
    ]);
  });
});
