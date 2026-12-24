/** @jest-environment node */
import { initDatabase } from '..';
import { listBriefNotes, setBulletDone } from '../brief';
import type { RepoDeps } from '../deps';
import { onFollowUpsChanged } from '../followUpChanges';
import { addFriend, listFriends } from '../friends';
import { createMeetup } from '../meetups';
import { deleteNote, getNote, saveStandaloneNote, updateNote } from '../notes';
import { listTagUses } from '../tags';
import { openTestDatabase } from '../testing/node-sqlite';

async function notebook(...bullets: string[]) {
  const { db, raw } = openTestDatabase();
  await initDatabase(db);
  let n = 0;
  const deps: RepoDeps = { now: () => new Date(2026, 11, 23, 15, 0), newId: () => `id-${++n}` };
  const ana = (await addFriend(db, 'Ana', deps)).id;
  const noteId = (await saveStandaloneNote(
    db,
    { friendId: ana, spokeOn: '2026-12-20', bullets },
    deps,
  ))!;
  const ids = (await getNote(db, noteId))!.bullets.map(({ id }) => id);
  const read = async () => (await listBriefNotes(db, ana))[0];
  return { db, raw, deps, ana, noteId, ids, read };
}

afterEach(() => onFollowUpsChanged(null));

describe('getNote', () => {
  it('gives what the editor needs, Bullets in order', async () => {
    const { db, ana, noteId, ids } = await notebook('One', 'Two #followup');
    await setBulletDone(db, ids[1]!, new Date());
    expect(await getNote(db, noteId)).toEqual({
      id: noteId,
      friendId: ana,
      spokeOn: '2026-12-20',
      standalone: true,
      bullets: [
        { id: ids[0], text: 'One', done: false },
        { id: ids[1], text: 'Two #followup', done: true },
      ],
    });
    expect(await getNote(db, 'gone')).toBeNull();
  });
});

describe('updateNote', () => {
  it('edits, adds, removes and reorders Bullets, and reads their Tags again', async () => {
    const { db, deps, noteId, ids, read } = await notebook('One #work', 'Two', 'Three');
    await updateNote(
      db,
      noteId,
      {
        spokeOn: '2026-12-20',
        bullets: [
          { id: ids[2]!, text: 'Three #situation' },
          { id: null, text: 'New #followup' },
          { id: ids[0]!, text: 'One #home' },
          { id: ids[1]!, text: '  ' },
        ],
      },
      deps,
    );
    const { bullets } = (await read())!;
    expect(bullets.map(({ text, state }) => [text, state])).toEqual([
      ['Three #situation', 'open'],
      ['New #followup', 'open'],
      ['One #home', null],
    ]);
    expect([bullets[0]!.id, bullets[2]!.id]).toEqual([ids[2], ids[0]]);
    expect((await listTagUses(db)).map(({ tag }) => tag)).not.toContain('work');
  });

  it('keeps a Done Follow-up Done with its date', async () => {
    const { db, deps, noteId, ids, read } = await notebook('Rome #followup');
    const doneAt = new Date(2026, 11, 21, 9);
    await setBulletDone(db, ids[0]!, doneAt);
    await updateNote(
      db,
      noteId,
      { spokeOn: '2026-12-20', bullets: [{ id: ids[0]!, text: 'Rome, May #followup' }] },
      deps,
    );
    expect((await read())!.bullets[0]).toMatchObject({
      text: 'Rome, May #followup',
      state: 'done',
      doneAt: doneAt.toISOString(),
    });
  });

  it('moves Spoke on, and Last in touch with it, but never into the future', async () => {
    const { db, deps, ana, noteId, ids } = await notebook('One');
    const save = (spokeOn: string) =>
      updateNote(db, noteId, { spokeOn, bullets: [{ id: ids[0]!, text: 'One' }] }, deps);
    await save('2026-12-01');
    expect((await listFriends(db, deps)).find(({ id }) => id === ana)?.lastInTouch).toBe(
      '2026-12-01',
    );
    await expect(save('2026-12-24')).rejects.toThrow(/future/);
    expect((await getNote(db, noteId))?.spokeOn).toBe('2026-12-01');
  });

  it("leaves a Meetup's date alone", async () => {
    const { db, raw, deps, ana, noteId, ids } = await notebook('One');
    const meetupId = await createMeetup(
      db,
      { startsAt: new Date(2026, 11, 28, 20), place: null, friendIds: [ana] },
      deps,
    );
    raw.prepare('UPDATE note SET meetup_id = ?').run(meetupId);
    expect((await getNote(db, noteId))?.standalone).toBe(false);
    await updateNote(
      db,
      noteId,
      { spokeOn: '2026-12-01', bullets: [{ id: ids[0]!, text: 'Two' }] },
      deps,
    );
    expect(await getNote(db, noteId)).toMatchObject({
      spokeOn: '2026-12-20',
      bullets: [{ text: 'Two' }],
    });
  });

  it('changes nothing when no Bullet has text, or the Note is gone', async () => {
    const { db, deps, noteId, ids } = await notebook('One');
    const empty = { spokeOn: '2026-12-20', bullets: [{ id: ids[0]!, text: ' ' }] };
    await expect(updateNote(db, noteId, empty, deps)).rejects.toThrow(/no Bullets/);
    expect((await getNote(db, noteId))?.bullets).toHaveLength(1);
    const text = { spokeOn: '2026-12-20', bullets: [{ id: null, text: 'x' }] };
    await expect(updateNote(db, 'gone', text, deps)).rejects.toThrow(/no longer/);
  });
});

describe('deleteNote', () => {
  it('removes the Note with its Bullets and Tags, and keeps the Friend', async () => {
    const { db, raw, deps, ana, noteId } = await notebook('One #work', 'Two #followup');
    await deleteNote(db, noteId);
    for (const table of ['note', 'bullet', 'bullet_tag']) {
      expect(raw.prepare(`SELECT count(*) AS n FROM ${table}`).get()).toEqual({ n: 0 });
    }
    expect(await listFriends(db, deps)).toMatchObject([
      { id: ana, lastInTouch: null, hasNotes: false },
    ]);
  });
});

it('tells Meetup reminders after an edit and after deleting', async () => {
  const { db, deps, ana, noteId } = await notebook('One');
  const changed = jest.fn();
  onFollowUpsChanged(changed);
  const bullets = [{ id: null, text: 'New #followup' }];
  await updateNote(db, noteId, { spokeOn: '2026-12-20', bullets }, deps);
  await deleteNote(db, noteId);
  await deleteNote(db, noteId);
  expect(changed.mock.calls).toEqual([[ana], [ana]]);
});
