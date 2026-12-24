/** @jest-environment node */
import { initDatabase } from '..';
import type { RepoDeps } from '../deps';
import { addFriend, getFriend } from '../friends';
import {
  createMeetup,
  deleteMeetup,
  getMeetup,
  listMeetupNoteFriends,
  listUpcomingMeetups,
  MeetupNotUpcomingError,
  updateMeetup,
} from '../meetups';
import { openTestDatabase } from '../testing/node-sqlite';

const day = (d: number, h = 20, m = 0) => new Date(2026, 11, d, h, m);

async function notebook() {
  const { db, raw } = openTestDatabase();
  await initDatabase(db);
  let n = 0;
  let now = day(23, 15);
  const deps: RepoDeps = { now: () => now, newId: () => `id-${++n}` };
  const add = async (name: string) => (await addFriend(db, name, deps)).id;
  const [ana, ben, cid] = [await add('Ana'), await add('Ben'), await add('Cid')];
  /** A Note for a Meetup. The app can't write one before it starts, but the data allows it. */
  const writeNote = (id: string, friendId: string, meetupId: string, spokeOn: string) =>
    raw
      .prepare('INSERT INTO note VALUES (?, ?, ?, ?, ?, ?)')
      .run(id, friendId, meetupId, spokeOn, now.toISOString(), now.toISOString());
  const notes = () =>
    raw.prepare('SELECT id, meetup_id, spoke_on FROM note ORDER BY id').all() as {
      id: string;
      meetup_id: string | null;
      spoke_on: string;
    }[];
  return { db, raw, deps, ana, ben, cid, writeNote, notes, setNow: (d: Date) => (now = d) };
}

describe('createMeetup', () => {
  it('keeps the time, a tidy place and the order the Friends were picked', async () => {
    const { db, deps, ana, ben, cid } = await notebook();
    const id = await createMeetup(
      db,
      { startsAt: day(28), place: '  Bar   Lucía ', friendIds: [cid, ana, ben] },
      deps,
    );
    expect(await getMeetup(db, id)).toEqual({
      id,
      startsAt: day(28),
      place: 'Bar Lucía',
      friends: [
        { id: cid, name: 'Cid' },
        { id: ana, name: 'Ana' },
        { id: ben, name: 'Ben' },
      ],
    });
  });

  it('stores no place when it is blank', async () => {
    const { db, deps, ana } = await notebook();
    const id = await createMeetup(db, { startsAt: day(28), place: '  ', friendIds: [ana] }, deps);
    expect((await getMeetup(db, id))?.place).toBeNull();
  });

  it('refuses a time not in the future, and a Meetup with nobody, saving nothing', async () => {
    const { db, deps, ana } = await notebook();
    const create = (startsAt: Date, friendIds: string[]) =>
      createMeetup(db, { startsAt, place: null, friendIds }, deps);
    await expect(create(day(23, 14, 59), [ana])).rejects.toThrow(MeetupNotUpcomingError);
    await expect(create(day(23, 15), [ana])).rejects.toThrow(MeetupNotUpcomingError);
    await expect(create(day(28), [])).rejects.toThrow(/Friend/);
    await expect(create(day(28), [ana, 'nobody'])).rejects.toThrow();
    expect(await listUpcomingMeetups(db, deps)).toEqual([]);
  });
});

describe('listUpcomingMeetups', () => {
  it('lists soonest first and drops each once its start has passed', async () => {
    const { db, deps, ana, ben, setNow } = await notebook();
    const later = await createMeetup(
      db,
      { startsAt: day(28), place: null, friendIds: [ana, ben] },
      deps,
    );
    const tonight = await createMeetup(
      db,
      { startsAt: day(23), place: null, friendIds: [ben] },
      deps,
    );
    const ids = async () => (await listUpcomingMeetups(db, deps)).map(({ id }) => id);
    expect(await ids()).toEqual([tonight, later]);
    expect((await getFriend(db, ben, deps))?.lastInTouch).toBeNull();

    setNow(day(23, 20, 1));
    expect(await ids()).toEqual([later]);
    expect((await getFriend(db, ben, deps))?.lastInTouch).toBe('2026-12-23');
  });
});

describe('updateMeetup', () => {
  async function threeWithNotes() {
    const book = await notebook();
    const { db, deps, ana, ben, cid, writeNote } = book;
    const id = await createMeetup(
      db,
      { startsAt: day(28), place: 'Bar', friendIds: [ana, ben, cid] },
      deps,
    );
    writeNote('n-ana', ana, id, '2026-12-28');
    writeNote('n-ben', ben, id, '2026-12-28');
    writeNote('n-cid', cid, id, '2026-12-28');
    return { ...book, id };
  }

  it('detaches no Note when only the time changes', async () => {
    const { db, deps, id, ana, ben, cid, notes } = await threeWithNotes();
    await updateMeetup(
      db,
      id,
      { startsAt: day(28, 21), place: 'Bar', friendIds: [ana, ben, cid] },
      deps,
    );
    expect((await getMeetup(db, id))?.startsAt).toEqual(day(28, 21));
    expect(notes().map((n) => n.meetup_id)).toEqual([id, id, id]);
  });

  it('makes only the removed Friend’s Note standalone', async () => {
    const { db, deps, id, ana, cid, notes } = await threeWithNotes();
    await updateMeetup(db, id, { startsAt: day(28), place: 'Bar', friendIds: [ana, cid] }, deps);
    expect(notes()).toEqual([
      { id: 'n-ana', meetup_id: id, spoke_on: '2026-12-28' },
      { id: 'n-ben', meetup_id: null, spoke_on: '2026-12-28' },
      { id: 'n-cid', meetup_id: id, spoke_on: '2026-12-28' },
    ]);
    expect((await getMeetup(db, id))?.friends.map((f) => f.name)).toEqual(['Ana', 'Cid']);
  });

  it('keeps the Note of a Friend who was taken out and picked again', async () => {
    const { db, deps, id, ana, ben, cid, notes } = await threeWithNotes();
    await updateMeetup(
      db,
      id,
      { startsAt: day(28), place: 'Bar', friendIds: [ben, cid, ana] },
      deps,
    );
    expect(notes().map((n) => n.meetup_id)).toEqual([id, id, id]);
    expect((await getMeetup(db, id))?.friends.map((f) => f.name)).toEqual(['Ben', 'Cid', 'Ana']);
  });

  it('moves the Spoke on date of its Notes with the Meetup, but not of a detached one', async () => {
    const { db, deps, id, ana, cid, notes } = await threeWithNotes();
    await updateMeetup(db, id, { startsAt: day(30), place: 'Bar', friendIds: [ana, cid] }, deps);
    expect(notes().map((n) => n.spoke_on)).toEqual(['2026-12-30', '2026-12-28', '2026-12-30']);
  });

  it('adds Friends at the end and changes the place', async () => {
    const { db, deps, ana, ben } = await notebook();
    const id = await createMeetup(db, { startsAt: day(28), place: null, friendIds: [ben] }, deps);
    await updateMeetup(db, id, { startsAt: day(28), place: 'Park', friendIds: [ben, ana] }, deps);
    expect(await getMeetup(db, id)).toMatchObject({
      place: 'Park',
      friends: [{ name: 'Ben' }, { name: 'Ana' }],
    });
  });

  it('refuses a past time, nobody, a Meetup that already started, or one that is gone', async () => {
    const { db, deps, ana, setNow } = await notebook();
    const id = await createMeetup(db, { startsAt: day(24), place: null, friendIds: [ana] }, deps);
    const before = await getMeetup(db, id);
    const change = { startsAt: day(28), place: null, friendIds: [ana] };
    await expect(updateMeetup(db, id, { ...change, startsAt: day(22) }, deps)).rejects.toThrow(
      MeetupNotUpcomingError,
    );
    await expect(updateMeetup(db, id, { ...change, friendIds: [] }, deps)).rejects.toThrow(
      /Friend/,
    );
    await expect(updateMeetup(db, 'gone', change, deps)).rejects.toThrow(MeetupNotUpcomingError);
    setNow(day(24, 20, 1));
    await expect(updateMeetup(db, id, change, deps)).rejects.toThrow(MeetupNotUpcomingError);
    expect(await getMeetup(db, id)).toEqual(before);
  });
});

it('getMeetup returns null for an unknown id', async () => {
  const { db } = await notebook();
  expect(await getMeetup(db, 'nope')).toBeNull();
});

describe('deleteMeetup', () => {
  it('takes a Meetup without Notes off Upcoming', async () => {
    const { db, deps, ana, ben } = await notebook();
    const details = { startsAt: day(28), place: null };
    const gone = await createMeetup(db, { ...details, friendIds: [ana] }, deps);
    const kept = await createMeetup(db, { ...details, friendIds: [ana, ben] }, deps);
    expect(await listMeetupNoteFriends(db, gone)).toEqual([]);
    await deleteMeetup(db, gone);
    expect((await listUpcomingMeetups(db, deps)).map(({ id }) => id)).toEqual([kept]);
    expect(await getMeetup(db, gone)).toBeNull();
  });

  it('keeps its Notes as Standalone notes on the date of the Meetup', async () => {
    const { db, deps, ana, ben, cid, writeNote, notes } = await notebook();
    const id = await createMeetup(
      db,
      { startsAt: day(28), place: 'Bar', friendIds: [ben, ana, cid] },
      deps,
    );
    writeNote('n-ana', ana, id, '2026-12-28');
    writeNote('n-ben', ben, id, '2026-12-28');
    expect(await listMeetupNoteFriends(db, id)).toEqual([ben, ana]);
    await deleteMeetup(db, id);
    expect(notes()).toEqual([
      { id: 'n-ana', meetup_id: null, spoke_on: '2026-12-28' },
      { id: 'n-ben', meetup_id: null, spoke_on: '2026-12-28' },
    ]);
  });

  it('stops a past Meetup counting toward Last in touch, unless a Note of it is kept', async () => {
    const { db, deps, ana, ben, writeNote, setNow } = await notebook();
    const id = await createMeetup(
      db,
      { startsAt: day(24), place: null, friendIds: [ana, ben] },
      deps,
    );
    setNow(day(26));
    writeNote('n-ana', ana, id, '2026-12-24');
    const lastInTouch = async (friendId: string) =>
      (await getFriend(db, friendId, deps))?.lastInTouch;
    expect([await lastInTouch(ana), await lastInTouch(ben)]).toEqual(['2026-12-24', '2026-12-24']);
    await deleteMeetup(db, id);
    expect([await lastInTouch(ana), await lastInTouch(ben)]).toEqual(['2026-12-24', null]);
  });
});
