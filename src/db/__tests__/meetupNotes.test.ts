/** @jest-environment node */
import { initDatabase } from '..';
import { listBriefNotes } from '../brief';
import type { RepoDeps } from '../deps';
import { onFollowUpsChanged } from '../followUpChanges';
import { addFriend } from '../friends';
import { createMeetup, deleteMeetup } from '../meetups';
import { getNote, listMeetupNotes, saveMeetupNote, saveStandaloneNote } from '../notes';
import { openTestDatabase } from '../testing/node-sqlite';

/** Ana and Ben met on 28 Dec at 23:30; it is now the morning after. */
async function notebook() {
  const { db } = openTestDatabase();
  await initDatabase(db);
  let n = 0;
  let now = new Date(2026, 11, 23, 15);
  const deps: RepoDeps = { now: () => now, newId: () => `id-${++n}` };
  const ana = (await addFriend(db, 'Ana', deps)).id;
  const ben = (await addFriend(db, 'Ben', deps)).id;
  const meetupId = await createMeetup(
    db,
    { startsAt: new Date(2026, 11, 28, 23, 30), place: 'Bar Lucía', friendIds: [ana, ben] },
    deps,
  );
  const setNow = (date: Date) => (now = date);
  setNow(new Date(2026, 11, 29, 9));
  return { db, deps, ana, ben, meetupId, setNow };
}

afterEach(() => onFollowUpsChanged(null));

it("ties the Note to the Meetup, with the Meetup's date, Bullets and Tags", async () => {
  const { db, deps, ana, ben, meetupId } = await notebook();
  const changed = jest.fn();
  onFollowUpsChanged(changed);
  const id = await saveMeetupNote(
    db,
    { meetupId, friendId: ana, bullets: ['Visa #followup', ' ', 'Likes jazz'] },
    deps,
  );
  expect(await getNote(db, id!)).toMatchObject({
    friendId: ana,
    spokeOn: '2026-12-28',
    standalone: false,
    bullets: [{ text: 'Visa #followup' }, { text: 'Likes jazz' }],
  });
  expect((await listBriefNotes(db, ana))[0]!.bullets[0]).toMatchObject({
    kind: 'followup',
    state: 'open',
  });
  expect(await listBriefNotes(db, ben)).toEqual([]);
  expect(changed).toHaveBeenCalledWith(ana);
});

it('saves nothing when every Bullet is empty', async () => {
  const { db, deps, ana, meetupId } = await notebook();
  expect(await saveMeetupNote(db, { meetupId, friendId: ana, bullets: [' '] }, deps)).toBeNull();
  expect(await listMeetupNotes(db, meetupId)).toEqual([]);
});

it('lists only the Notes of that Meetup', async () => {
  const { db, deps, ana, ben, meetupId } = await notebook();
  await saveStandaloneNote(db, { friendId: ana, spokeOn: '2026-12-28', bullets: ['Call'] }, deps);
  const id = await saveMeetupNote(db, { meetupId, friendId: ben, bullets: ['Hi'] }, deps);
  expect((await listMeetupNotes(db, meetupId)).map((note) => note.id)).toEqual([id]);
});

it('refuses a second Note, a Friend who is not there, a deleted Meetup and a later day', async () => {
  const { db, deps, ana, meetupId, setNow } = await notebook();
  const cleo = (await addFriend(db, 'Cleo', deps)).id;
  const save = (friendId: string) =>
    saveMeetupNote(db, { meetupId, friendId, bullets: ['Hi'] }, deps);
  setNow(new Date(2026, 11, 27, 9));
  await expect(save(ana)).rejects.toThrow('future');
  setNow(new Date(2026, 11, 29, 9));
  await save(ana);
  await expect(save(ana)).rejects.toThrow();
  await expect(save(cleo)).rejects.toThrow('not at the Meetup');
  await deleteMeetup(db, meetupId);
  await expect(save(ana)).rejects.toThrow('not at the Meetup');
  expect(await listBriefNotes(db, ana)).toHaveLength(1);
  expect(await listBriefNotes(db, cleo)).toEqual([]);
});
