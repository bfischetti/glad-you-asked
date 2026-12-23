/** @jest-environment node */
import { initDatabase } from '..';
import type { RepoDeps } from '../deps';
import { listBriefNotes } from '../brief';
import {
  addFriend,
  archiveFriend,
  getFriend,
  listFriends,
  renameFriend,
  unarchiveFriend,
} from '../friends';
import { createMeetup, listUpcomingMeetups } from '../meetups';
import { saveStandaloneNote } from '../notes';
import { addRelation, listRelations } from '../relations';
import { openTestDatabase } from '../testing/node-sqlite';

let n = 0;
const now = new Date(2026, 11, 23, 15);
const deps: RepoDeps = { now: () => now, newId: () => `id-${++n}` };

async function notebook() {
  const { db } = openTestDatabase();
  await initDatabase(db);
  return { db, martin: (await addFriend(db, 'Martin', deps)).id };
}

describe('renameFriend', () => {
  it('shows the new name, tidied, on the Brief, in lists and on upcoming Meetups', async () => {
    const { db, martin } = await notebook();
    const startsAt = new Date(2026, 11, 28, 20);
    await createMeetup(db, { startsAt, place: null, friendIds: [martin] }, deps);
    await renameFriend(db, martin, '  Martín \n Paz ');
    expect((await getFriend(db, martin, deps))?.name).toBe('Martín Paz');
    expect((await listFriends(db, deps)).map(({ name }) => name)).toEqual(['Martín Paz']);
    const [meetup] = await listUpcomingMeetups(db, deps);
    expect(meetup?.friends.map(({ name }) => name)).toEqual(['Martín Paz']);
  });

  it('allows a name another Friend has, and leaves that Friend alone', async () => {
    const { db, martin } = await notebook();
    const ana = (await addFriend(db, 'Ana', deps)).id;
    await renameFriend(db, martin, 'Ana');
    const friends = await listFriends(db, deps);
    expect(friends.map(({ id, name }) => [id, name]).sort()).toEqual(
      [
        [martin, 'Ana'],
        [ana, 'Ana'],
      ].sort(),
    );
  });

  it('needs a name, and a Friend who is still there', async () => {
    const { db, martin } = await notebook();
    await expect(renameFriend(db, martin, ' \n ')).rejects.toThrow(/name/);
    await expect(renameFriend(db, 'gone', 'Ana')).rejects.toThrow(/gone/);
    expect((await getFriend(db, martin, deps))?.name).toBe('Martin');
  });
});

describe('archiveFriend', () => {
  it('marks them Archived and keeps their Notes, Relations and Meetups; and back', async () => {
    const { db, martin } = await notebook();
    await saveStandaloneNote(
      db,
      { friendId: martin, spokeOn: '2026-12-20', bullets: ['Rome? #followup'] },
      deps,
    );
    await addRelation(db, martin, { name: 'Sofía', relation: '', note: '' }, deps);
    await createMeetup(
      db,
      { startsAt: new Date(2026, 11, 28, 20), place: null, friendIds: [martin] },
      deps,
    );
    const everything = async () => ({
      friend: await getFriend(db, martin, deps),
      notes: await listBriefNotes(db, martin),
      relations: await listRelations(db, martin),
      meetups: await listUpcomingMeetups(db, deps),
    });
    const before = await everything();
    expect(before.notes).toHaveLength(1);

    await archiveFriend(db, martin, deps);
    expect(await everything()).toEqual({ ...before, friend: { ...before.friend, archived: true } });

    await unarchiveFriend(db, martin);
    expect(await everything()).toEqual(before);
  });

  it('leaves other Friends alone', async () => {
    const { db, martin } = await notebook();
    await addFriend(db, 'Ana', deps);
    await archiveFriend(db, martin, deps);
    const archived = (await listFriends(db, deps)).filter((friend) => friend.archived);
    expect(archived.map(({ name }) => name)).toEqual(['Martin']);
  });
});
