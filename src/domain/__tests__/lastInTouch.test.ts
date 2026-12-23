import {
  lastInTouch,
  lastInTouchBucket,
  orderArchivedFriends,
  orderFriendsForHome,
} from '../lastInTouch';

const now = new Date(2026, 11, 23, 15, 0);

describe('lastInTouch', () => {
  it('counts the local date of a Meetup that has started, with no Note needed', () => {
    expect(
      lastInTouch({
        attendedMeetupStarts: [new Date(2026, 11, 12, 23, 30)],
        standaloneNoteSpokeOn: [],
        now,
      }),
    ).toBe('2026-12-12');
  });

  it('counts a Meetup earlier today', () => {
    expect(
      lastInTouch({
        attendedMeetupStarts: [new Date(2026, 11, 23, 14, 59)],
        standaloneNoteSpokeOn: [],
        now,
      }),
    ).toBe('2026-12-23');
  });

  it('counts the Spoke on dates of Standalone notes', () => {
    expect(
      lastInTouch({
        attendedMeetupStarts: [],
        standaloneNoteSpokeOn: ['2026-11-30', '2026-12-02', '2025-12-31'],
        now,
      }),
    ).toBe('2026-12-02');
  });

  it('takes the latest of Meetups and Standalone notes, whichever kind it is', () => {
    const meetup = new Date(2026, 11, 5, 20, 0);
    expect(
      lastInTouch({ attendedMeetupStarts: [meetup], standaloneNoteSpokeOn: ['2026-12-01'], now }),
    ).toBe('2026-12-05');
    expect(
      lastInTouch({ attendedMeetupStarts: [meetup], standaloneNoteSpokeOn: ['2026-12-10'], now }),
    ).toBe('2026-12-10');
  });

  it('ignores a Meetup that has not started before now', () => {
    expect(
      lastInTouch({
        attendedMeetupStarts: [now, new Date(2026, 11, 23, 20, 0), new Date(2026, 11, 28, 20, 0)],
        standaloneNoteSpokeOn: ['2026-12-01'],
        now,
      }),
    ).toBe('2026-12-01');
  });

  it('is null with no past Meetups and no Standalone notes', () => {
    expect(
      lastInTouch({
        attendedMeetupStarts: [new Date(2026, 11, 28, 20, 0)],
        standaloneNoteSpokeOn: [],
        now,
      }),
    ).toBeNull();
  });
});

describe('lastInTouchBucket', () => {
  it.each([
    ['2026-12-23', { unit: 'today' }],
    ['2026-12-22', { unit: 'yesterday' }],
    ['2026-12-21', { unit: 'days', count: 2 }],
    ['2026-12-17', { unit: 'days', count: 6 }],
    ['2026-12-16', { unit: 'weeks', count: 1 }],
    ['2026-12-10', { unit: 'weeks', count: 1 }],
    ['2026-12-09', { unit: 'weeks', count: 2 }],
    ['2026-11-24', { unit: 'weeks', count: 4 }],
    ['2026-11-23', { unit: 'months', count: 1 }],
    ['2025-12-24', { unit: 'months', count: 12 }],
    ['2025-12-23', { unit: 'years', count: 1 }],
    ['2024-12-23', { unit: 'years', count: 2 }],
  ])('buckets %s as %j', (date, bucket) => {
    expect(lastInTouchBucket(date, '2026-12-23')).toEqual(bucket);
  });

  it('treats a date ahead of today (the phone moved timezone) as today', () => {
    expect(lastInTouchBucket('2026-12-24', '2026-12-23')).toEqual({ unit: 'today' });
  });
});

describe('orderFriendsForHome', () => {
  const friend = (name: string, date: string | null, archived = false) => ({
    name,
    archived,
    lastInTouch: date,
  });
  const names = (friends: readonly { name: string }[]) => friends.map((f) => f.name);

  it('puts the most recently in touch first and Friends with no Last in touch at the bottom', () => {
    const friends = [
      friend('Ana', null),
      friend('Ben', '2025-12-31'),
      friend('Carla', '2026-12-20'),
      friend('Dan', '2026-01-02'),
    ];
    expect(names(orderFriendsForHome(friends))).toEqual(['Carla', 'Dan', 'Ben', 'Ana']);
  });

  it('leaves out Archived friends', () => {
    const friends = [friend('Ana', '2026-12-20', true), friend('Ben', null)];
    expect(names(orderFriendsForHome(friends))).toEqual(['Ben']);
  });

  it('keeps only Archived friends, in the same order, for their own list', () => {
    const friends = [
      friend('Zoe', null, true),
      friend('Ana', null, true),
      friend('Ben', '2026-12-20'),
      friend('Carla', '2025-12-20', true),
    ];
    expect(names(orderArchivedFriends(friends))).toEqual(['Carla', 'Ana', 'Zoe']);
  });

  it('breaks ties by name, ignoring accents and case', () => {
    const tied = ['Zoe', 'Álvaro', 'bruno', 'Eva', 'Édgar', 'Ana'];
    const expected = ['Álvaro', 'Ana', 'bruno', 'Édgar', 'Eva', 'Zoe'];
    expect(names(orderFriendsForHome(tied.map((n) => friend(n, '2026-12-20'))))).toEqual(expected);
    expect(names(orderFriendsForHome(tied.map((n) => friend(n, null))))).toEqual(expected);
  });

  it('orders names that differ only by accent the same way every time', () => {
    const a = friend('Martin', null);
    const b = friend('Martín', null);
    expect(orderFriendsForHome([a, b])).toEqual(orderFriendsForHome([b, a]));
  });

  it('does not change its input and keeps extra fields', () => {
    const friends = [
      { ...friend('Ana', null), id: 'a' },
      { ...friend('Ben', '2026-12-20'), id: 'b' },
    ];
    expect(orderFriendsForHome(friends).map((f) => f.id)).toEqual(['b', 'a']);
    expect(names(friends)).toEqual(['Ana', 'Ben']);
  });
});
