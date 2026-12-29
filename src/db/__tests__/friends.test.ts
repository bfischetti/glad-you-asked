/** @jest-environment node */
import { initDatabase } from '..';
import type { RepoDeps } from '../deps';
import { listBriefNotes } from '../brief';
import {
  addFriend,
  archiveFriend,
  countBeforeDelete,
  deleteFriend,
  getFriend,
  listFriends,
  renameFriend,
  unarchiveFriend,
} from '../friends';
import { addImportantDate } from '../importantDates';
import { createMeetup, listUpcomingMeetups } from '../meetups';
import { listMeetupNotes, saveMeetupNote, saveStandaloneNote } from '../notes';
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

describe('deleteFriend', () => {
  const day = (d: number, hour = 20) => new Date(2026, 11, d, hour);

  async function withMeetups() {
    const { db, raw } = openTestDatabase();
    await initDatabase(db);
    let time = new Date(2026, 11, 1);
    const at: RepoDeps = { ...deps, now: () => time };
    const martin = (await addFriend(db, 'Martín', at)).id;
    const lucia = (await addFriend(db, 'Lucía', at)).id;
    const plan = (startsAt: Date, ...friendIds: string[]) =>
      createMeetup(db, { startsAt, place: null, friendIds }, at);
    const pastAlone = await plan(day(10), martin);
    const pastBoth = await plan(day(11), martin, lucia);
    const alone = await plan(day(28), martin);
    const both = await plan(day(29), martin, lucia);
    const lucias = await plan(day(30), lucia);
    time = now;
    const write = (friendId: string, ...bullets: string[]) =>
      saveStandaloneNote(db, { friendId, spokeOn: '2026-12-20', bullets }, at);
    await write(martin, 'Rome? #followup #travel', 'Loves jazz');
    await write(martin, 'New job #work');
    await write(lucia, 'Paris #travel');
    await addRelation(db, martin, { name: 'Sofía', relation: '', note: '' }, at);
    await addRelation(db, lucia, { name: 'Teo', relation: '', note: '' }, at);
    const count = (table: string) =>
      (raw.prepare(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n;
    return { db, at, martin, lucia, pastAlone, pastBoth, alone, both, lucias, count };
  }

  it('says how many Notes and upcoming Meetups it affects', async () => {
    const { db, at, martin, lucia } = await withMeetups();
    await addImportantDate(
      db,
      martin,
      {
        kind: 'birthday',
        label: null,
        month: 3,
        day: 14,
        year: null,
      },
      at,
    );
    expect(await countBeforeDelete(db, martin, at)).toEqual({
      notes: 2,
      importantDates: 1,
      upcomingMeetups: 2,
      drafts: 0,
    });
    expect(await countBeforeDelete(db, lucia, at)).toEqual({
      notes: 1,
      importantDates: 0,
      upcomingMeetups: 2,
      drafts: 0,
    });
  });

  it('removes everything about them, and nothing about anyone else', async () => {
    const { db, at, martin, lucia, count } = await withMeetups();
    await deleteFriend(db, martin);
    expect((await listFriends(db, at)).map(({ name }) => name)).toEqual(['Lucía']);
    expect(await listBriefNotes(db, martin)).toEqual([]);
    expect(await listBriefNotes(db, lucia)).toHaveLength(1);
    expect(await listRelations(db, lucia)).toHaveLength(1);
    expect(['note', 'bullet', 'bullet_tag', 'relation'].map(count)).toEqual([1, 1, 1, 1]);
  });

  it('deletes the Meetups left with no one, past ones too, and says which it touched', async () => {
    const { db, at, martin, pastAlone, pastBoth, alone, both, lucias, count } = await withMeetups();
    const { deletedMeetupIds, keptMeetupIds } = await deleteFriend(db, martin);
    expect([...deletedMeetupIds].sort()).toEqual([pastAlone, alone].sort());
    expect([...keptMeetupIds].sort()).toEqual([pastBoth, both].sort());
    expect(count('meetup')).toBe(3);
    const upcoming = await listUpcomingMeetups(db, at);
    expect(upcoming.map(({ id, friends }) => [id, friends.map(({ name }) => name)])).toEqual([
      [both, ['Lucía']],
      [lucias, ['Lucía']],
    ]);
  });

  it("removes their Note of a shared Meetup, and keeps the other Friend's tied to it", async () => {
    const { db, at, martin, lucia, pastBoth } = await withMeetups();
    for (const friendId of [martin, lucia]) {
      await saveMeetupNote(db, { meetupId: pastBoth, friendId, bullets: ['Jazz'] }, at);
    }
    await deleteFriend(db, martin);
    expect(await listMeetupNotes(db, pastBoth)).toMatchObject([
      { friendId: lucia, standalone: false, spokeOn: '2026-12-11' },
    ]);
  });

  it('does nothing for a Friend who is already gone', async () => {
    const { db, count } = await withMeetups();
    expect(await deleteFriend(db, 'gone')).toEqual({ deletedMeetupIds: [], keptMeetupIds: [] });
    expect(count('friend')).toBe(2);
    expect(count('meetup')).toBe(5);
  });
});
