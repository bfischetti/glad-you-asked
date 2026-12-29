/** @jest-environment node */
import type { DraftContent, DraftOf } from '@/domain/draft';

import { initDatabase } from '..';
import { setBulletDone } from '../brief';
import type { RepoDeps } from '../deps';
import {
  countDrafts,
  findDraft,
  findDrafts,
  getDraft,
  hasUnfinishedEdit,
  keepDraft,
  listDrafts,
  removeDraft,
} from '../drafts';
import { addFriend, archiveFriend, countBeforeDelete, deleteFriend, listFriends } from '../friends';
import { createMeetup, deleteMeetup, updateMeetup } from '../meetups';
import { deleteNote, getNote, saveMeetupNote, saveStandaloneNote, updateNote } from '../notes';
import { listTagUses } from '../tags';
import { openTestDatabase } from '../testing/node-sqlite';

const content = (text: string, spokeOn = '2026-12-20'): DraftContent => ({
  spokeOn,
  bullets: [{ id: null, text }],
});
const about = (friendId: string): DraftOf => ({ friendId, noteId: null, meetupId: null });

/** Ana and Ben, a Meetup of both on 28 Dec, and a saved Note about Ana. It is 23 Dec. */
async function notebook() {
  const { db, raw } = openTestDatabase();
  await initDatabase(db);
  let n = 0;
  let now = new Date(2026, 11, 23, 15);
  const deps: RepoDeps = { now: () => now, newId: () => `id-${++n}` };
  const ana = (await addFriend(db, 'Ana', deps)).id;
  const ben = (await addFriend(db, 'Ben', deps)).id;
  const meetup = { startsAt: new Date(2026, 11, 28, 23, 30), place: null, friendIds: [ana, ben] };
  const meetupId = await createMeetup(db, meetup, deps);
  const noteId = (await saveStandaloneNote(
    db,
    { friendId: ana, spokeOn: '2026-12-12', bullets: ['Rome #followup', 'Loves jazz'] },
    deps,
  ))!;
  /** A minute later each time, so which was last is clear. */
  const keep = (id: string, of: DraftOf, what = content(id)) => {
    now = new Date(now.getTime() + 60_000);
    return keepDraft(db, id, of, what, deps);
  };
  const edit: DraftOf = { friendId: ana, noteId, meetupId: null };
  const atMeetup: DraftOf = { friendId: ana, noteId: null, meetupId };
  const setNow = (date: Date) => (now = date);
  return { db, raw, deps, ana, ben, meetup, meetupId, noteId, keep, edit, atMeetup, setNow };
}

it('comes back as it was typed, and changes in place', async () => {
  const { db, ana, keep, edit } = await notebook();
  const bullets = [
    { id: 'b-1', text: 'Rome ' },
    { id: null, text: '' },
  ];
  await keep('d-1', edit, { spokeOn: '2026-12-20', bullets });
  expect(await getDraft(db, 'd-1')).toEqual({
    id: 'd-1',
    ...edit,
    spokeOn: '2026-12-20',
    bullets,
    changedAt: new Date(2026, 11, 23, 15, 1),
  });
  await keep('d-1', edit, content('Paris', '2026-12-21'));
  expect(await findDraft(db, edit)).toMatchObject({
    ...content('Paris', '2026-12-21'),
    changedAt: new Date(2026, 11, 23, 15, 2),
  });
  expect(await countDrafts(db)).toBe(1);
  await removeDraft(db, 'd-1');
  expect(await getDraft(db, 'd-1')).toBeNull();
  expect(await findDraft(db, about(ana))).toBeNull();
});

it('opens only the Draft of what it was started for', async () => {
  const { db, ana, ben, noteId, keep, edit, atMeetup } = await notebook();
  await keep('edit', edit);
  await keep('meetup', atMeetup);
  expect(await findDraft(db, about(ana))).toBeNull();
  await keep('new', about(ana));
  await keep('ben', about(ben));

  expect((await findDraft(db, about(ana)))?.id).toBe('new');
  expect((await findDraft(db, edit))?.id).toBe('edit');
  expect((await findDraft(db, atMeetup))?.id).toBe('meetup');
  expect(await findDraft(db, { ...atMeetup, friendId: ben })).toBeNull();
  const found = await findDrafts(db, [{ ...atMeetup, friendId: ben }, atMeetup]);
  expect(found.map(({ id }) => id)).toEqual(['meetup']);
  expect(await hasUnfinishedEdit(db, noteId)).toBe(true);
  expect(await countDrafts(db)).toBe(4);
});

it('lists them for Home, changed last first, without their text', async () => {
  const { db, ana, ben, keep, edit, atMeetup, deps } = await notebook();
  await keep('edit', edit);
  await keep('meetup', atMeetup);
  await keep('ben', about(ben));
  await keep('edit', edit, content('IVF #sensitive', '2026-12-21'));
  await archiveFriend(db, ben, deps);

  const list = await listDrafts(db);
  expect(list).toEqual([
    expect.objectContaining({
      id: 'edit',
      friend: { id: ana, name: 'Ana' },
      // What the saved Note has, not the Draft.
      editsNoteFrom: '2026-12-12',
      meetupOn: null,
    }),
    expect.objectContaining({ id: 'ben', friend: { id: ben, name: 'Ben' }, editsNoteFrom: null }),
    expect.objectContaining({ id: 'meetup', editsNoteFrom: null, meetupOn: '2026-12-28' }),
  ]);
  expect(JSON.stringify(list)).not.toContain('IVF');
});

describe('saving', () => {
  it('removes the Draft with the save, for each kind of Note', async () => {
    const { db, ana, meetupId, noteId, keep, edit, atMeetup, deps, setNow } = await notebook();
    await keep('new', about(ana));
    await keep('edit', edit);
    await keep('meetup', atMeetup);
    setNow(new Date(2026, 11, 29, 9));

    const note = { friendId: ana, bullets: ['Visa'] };
    await saveStandaloneNote(db, { ...note, spokeOn: '2026-12-20', draftId: 'new' }, deps);
    expect((await listDrafts(db)).map(({ id }) => id)).toEqual(['meetup', 'edit']);
    const { bullets } = (await getNote(db, noteId))!;
    await updateNote(db, noteId, { spokeOn: '2026-12-12', bullets, draftId: 'edit' }, deps);
    await saveMeetupNote(db, { ...note, meetupId, draftId: 'meetup' }, deps);
    expect(await countDrafts(db)).toBe(0);
  });

  it('keeps the Draft when the save fails', async () => {
    const { db, ana, noteId, keep, edit, deps } = await notebook();
    await keep('new', about(ana));
    await keep('edit', edit);
    const tomorrow = { spokeOn: '2026-12-24' };
    await expect(
      saveStandaloneNote(
        db,
        { friendId: ana, bullets: ['Visa'], draftId: 'new', ...tomorrow },
        deps,
      ),
    ).rejects.toThrow('future');
    const bullets = [{ id: null, text: 'Visa' }];
    await expect(
      updateNote(db, noteId, { bullets, draftId: 'edit', ...tomorrow }, deps),
    ).rejects.toThrow('future');
    expect(await countDrafts(db)).toBe(2);
  });

  it('removes a Draft that had its text cleared, which saves no Note', async () => {
    const { db, ana, keep, deps } = await notebook();
    await keep('new', about(ana));
    const empty = { friendId: ana, spokeOn: '2026-12-20', bullets: [' '], draftId: 'new' };
    expect(await saveStandaloneNote(db, empty, deps)).toBeNull();
    expect(await countDrafts(db)).toBe(0);
  });

  it('never undoes a Follow-up ticked or reopened since the edit began', async () => {
    const { db, noteId, keep, edit, deps } = await notebook();
    const [rome] = (await getNote(db, noteId))!.bullets;
    const typed = [{ id: rome!.id, text: 'Rome in May #followup' }];
    const isDone = async () => (await getNote(db, noteId))!.bullets[0]!.done;
    const saveEdit = async () => {
      const { spokeOn, bullets } = (await findDraft(db, edit))!;
      await updateNote(db, noteId, { spokeOn, bullets, draftId: 'edit' }, deps);
    };

    await keep('edit', edit, { spokeOn: '2026-12-12', bullets: typed });
    await setBulletDone(db, rome!.id, deps.now());
    await saveEdit();
    expect(await isDone()).toBe(true);

    await keep('edit', edit, { spokeOn: '2026-12-12', bullets: typed });
    await setBulletDone(db, rome!.id, null);
    await saveEdit();
    expect(await isDone()).toBe(false);
  });
});

it('changes nothing else in the notebook', async () => {
  const { db, ana, noteId, keep, edit } = await notebook();
  const all = async () => [await listFriends(db), await getNote(db, noteId), await listTagUses(db)];
  const before = await all();
  await keep('new', about(ana), content('Visa #followup #work', '2026-12-22'));
  await keep('edit', edit, content('Gone', '2026-12-22'));
  expect(await all()).toEqual(before);
});

describe('when what it was for goes', () => {
  it('goes with its Friend, who says how many there are', async () => {
    const { db, ana, ben, keep, edit, atMeetup, deps } = await notebook();
    await keep('new', about(ana));
    await keep('edit', edit);
    await keep('meetup', atMeetup);
    await keep('ben', about(ben));
    expect(await countBeforeDelete(db, ana, deps)).toMatchObject({ drafts: 3 });
    await deleteFriend(db, ana);
    expect((await listDrafts(db)).map(({ id }) => id)).toEqual(['ben']);
  });

  it('goes with the Note being edited', async () => {
    const { db, ana, noteId, keep, edit } = await notebook();
    await keep('new', about(ana));
    await keep('edit', edit);
    await deleteNote(db, noteId);
    expect((await listDrafts(db)).map(({ id }) => id)).toEqual(['new']);
    // A write that was still on its way brings nothing back.
    await expect(keep('edit', edit)).rejects.toThrow('FOREIGN KEY');
  });

  it("stays without its Meetup, for a Standalone note with the Meetup's date", async () => {
    const { db, ana, keep, atMeetup, meetupId } = await notebook();
    await keep('meetup', atMeetup, content('Visa', '2026-12-28'));
    await keep('new', about(ana));
    await deleteMeetup(db, meetupId);
    expect(await getDraft(db, 'meetup')).toMatchObject({
      ...about(ana),
      ...content('Visa', '2026-12-28'),
    });
    // Both are kept, and the one changed last opens.
    expect((await listDrafts(db)).map(({ id }) => id)).toEqual(['new', 'meetup']);
    expect((await findDraft(db, about(ana)))?.id).toBe('new');
    await keep('meetup', about(ana));
    expect((await findDraft(db, about(ana)))?.id).toBe('meetup');
  });

  it('follows its Meetup to another day, until its Friend is removed from it', async () => {
    const { db, ben, keep, atMeetup, meetup, meetupId, deps } = await notebook();
    await keep('meetup', atMeetup, content('Visa', '2026-12-28'));
    const moved = { ...meetup, startsAt: new Date(2026, 11, 30, 20) };
    await updateMeetup(db, meetupId, moved, deps);
    expect(await getDraft(db, 'meetup')).toMatchObject({ meetupId, spokeOn: '2026-12-30' });

    const without = { ...moved, startsAt: new Date(2027, 0, 2, 20), friendIds: [ben] };
    await updateMeetup(db, meetupId, without, deps);
    expect(await getDraft(db, 'meetup')).toMatchObject({ meetupId: null, spokeOn: '2026-12-30' });
  });
});
