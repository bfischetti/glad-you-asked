/** @jest-environment node */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { initDatabase } from '..';
import { listBriefNotes, setBulletDone } from '../brief';
import type { RepoDeps } from '../deps';
import { addFriend } from '../friends';
import { saveStandaloneNote } from '../notes';
import { openTestDatabase } from '../testing/node-sqlite';

function fakeDeps(): RepoDeps {
  let n = 0;
  return { now: () => new Date(2026, 11, 23, 15, 0), newId: () => `id-${++n}` };
}

async function notebook(path?: string) {
  const { db, raw } = openTestDatabase(path);
  await initDatabase(db);
  return { db, raw };
}

describe('listBriefNotes', () => {
  it("returns the Friend's own Notes with their Bullets in order", async () => {
    const { db } = await notebook();
    const deps = fakeDeps();
    const ana = await addFriend(db, 'Ana', deps);
    const ben = await addFriend(db, 'Ben', deps);
    const noteId = await saveStandaloneNote(
      db,
      { friendId: ana.id, spokeOn: '2026-12-12', bullets: ['Loves jazz', 'Ask #followup'] },
      deps,
    );
    await saveStandaloneNote(
      db,
      { friendId: ben.id, spokeOn: '2026-12-13', bullets: ['Not about Ana'] },
      deps,
    );

    const notes = await listBriefNotes(db, ana.id);
    expect(notes).toEqual([
      {
        id: noteId,
        spokeOn: '2026-12-12',
        writtenAt: deps.now().toISOString(),
        place: null,
        bullets: [
          expect.objectContaining({
            position: 0,
            text: 'Loves jazz',
            kind: null,
            state: null,
            doneAt: null,
          }),
          expect.objectContaining({
            position: 1,
            text: 'Ask #followup',
            kind: 'followup',
            state: 'open',
            doneAt: null,
          }),
        ],
      },
    ]);
  });

  it("includes a Meetup note's place", async () => {
    const { db, raw } = await notebook();
    const deps = fakeDeps();
    const ana = await addFriend(db, 'Ana', deps);
    const at = '2026-12-02T20:00:00.000Z';
    raw.prepare('INSERT INTO meetup VALUES (?, ?, ?, ?)').run('m-1', at, 'Bar Lucía', at);
    raw.prepare('INSERT INTO meetup_friend VALUES (?, ?, 0)').run('m-1', ana.id);
    raw
      .prepare('INSERT INTO note VALUES (?, ?, ?, ?, ?, ?)')
      .run('n-1', ana.id, 'm-1', '2026-12-02', at, at);
    expect(await listBriefNotes(db, ana.id)).toEqual([
      { id: 'n-1', spokeOn: '2026-12-02', writtenAt: at, place: 'Bar Lucía', bullets: [] },
    ]);
  });

  it('returns nothing for a Friend without Notes', async () => {
    const { db } = await notebook();
    const ana = await addFriend(db, 'Ana', fakeDeps());
    expect(await listBriefNotes(db, ana.id)).toEqual([]);
  });
});

describe('setBulletDone', () => {
  const doneAt = new Date(Date.UTC(2027, 0, 3, 10));

  async function withFollowUp(path?: string) {
    const { db, raw } = await notebook(path);
    const deps = fakeDeps();
    const ana = await addFriend(db, 'Ana', deps);
    await saveStandaloneNote(
      db,
      { friendId: ana.id, spokeOn: '2026-12-12', bullets: ['Ask #followup', 'Plain'] },
      deps,
    );
    const [note] = await listBriefNotes(db, ana.id);
    return { db, raw, ana, followUp: note!.bullets[0]!, plain: note!.bullets[1]! };
  }

  it('marks a Follow-up Done with its date, and Open again', async () => {
    const { db, ana, followUp } = await withFollowUp();
    await setBulletDone(db, followUp.id, doneAt);
    expect((await listBriefNotes(db, ana.id))[0]!.bullets[0]).toEqual({
      ...followUp,
      state: 'done',
      doneAt: doneAt.toISOString(),
    });
    await setBulletDone(db, followUp.id, null);
    expect((await listBriefNotes(db, ana.id))[0]!.bullets[0]).toEqual(followUp);
  });

  it('is still Done after closing and reopening the notebook', async () => {
    const path = join(mkdtempSync(join(tmpdir(), 'gya-brief-')), 'notebook.db');
    const { db, raw, ana, followUp } = await withFollowUp(path);
    await setBulletDone(db, followUp.id, doneAt);
    raw.close();
    const reopened = await notebook(path);
    expect((await listBriefNotes(reopened.db, ana.id))[0]!.bullets[0]).toMatchObject({
      state: 'done',
      doneAt: doneAt.toISOString(),
    });
  });

  it('rejects a plain or missing Bullet, changing nothing', async () => {
    const { db, ana, plain } = await withFollowUp();
    await expect(setBulletDone(db, plain.id, doneAt)).rejects.toThrow(/Follow-up or Situation/);
    await expect(setBulletDone(db, 'nope', doneAt)).rejects.toThrow(/Follow-up or Situation/);
    expect((await listBriefNotes(db, ana.id))[0]!.bullets[1]).toEqual(plain);
  });
});
