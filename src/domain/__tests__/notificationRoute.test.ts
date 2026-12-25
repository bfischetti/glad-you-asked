import { notificationRoute, readNotificationData } from '../notificationRoute';

const martin = { id: 'f-1', name: 'Martín' };
const lucia = { id: 'f-2', name: 'Lucía' };

describe('readNotificationData', () => {
  it('reads our payload, without anything else in it', () => {
    expect(readNotificationData({ kind: 'before', meetupId: 'm-1', extra: 1 })).toEqual({
      kind: 'before',
      meetupId: 'm-1',
    });
    expect(readNotificationData({ kind: 'after', meetupId: 'm-1' })?.kind).toBe('after');
    expect(readNotificationData({ kind: 'date', friendId: 'f-1', label: 'x' })).toEqual({
      kind: 'date',
      friendId: 'f-1',
    });
  });

  it.each([
    null,
    undefined,
    'before',
    {},
    { kind: 'before' },
    { kind: 'before', meetupId: '' },
    { kind: 'before', meetupId: 7 },
    { kind: 'backup', meetupId: 'm-1' },
    { kind: 'date', meetupId: 'm-1' },
    { kind: 'date', friendId: '' },
  ])('ignores %j', (payload) => {
    expect(readNotificationData(payload)).toBeNull();
  });
});

const now = new Date(2026, 11, 28, 23);
const startsAt = new Date(2026, 11, 28, 20);

describe('notificationRoute, before a Meetup', () => {
  const route = (friends: { id: string; name: string }[]) =>
    notificationRoute({ kind: 'before', meetupId: 'm-1' }, { startsAt, friends }, now);

  it('leads to the Brief of the only Friend', () => {
    expect(route([martin])).toEqual({ screen: 'brief', friendId: 'f-1', name: 'Martín' });
  });

  it('leads to the Combined brief for several', () => {
    expect(route([martin, lucia])).toEqual({ screen: 'combinedBrief', meetupId: 'm-1' });
  });

  it('leads home when nobody attends or the Meetup is gone', () => {
    expect(route([])).toEqual({ screen: 'home' });
    expect(notificationRoute({ kind: 'before', meetupId: 'm-1' }, null, now)).toEqual({
      screen: 'home',
    });
  });
});

describe('notificationRoute, after a Meetup', () => {
  const route = (meetup: Parameters<typeof notificationRoute>[1]) =>
    notificationRoute({ kind: 'after', meetupId: 'm-1' }, meetup, now);

  it('leads to Capture for one Friend or several', () => {
    const capture = { screen: 'capture', meetupId: 'm-1' };
    expect(route({ startsAt, friends: [martin] })).toEqual(capture);
    expect(route({ startsAt, friends: [martin, lucia] })).toEqual(capture);
  });

  it('leads home when nobody attends or the Meetup is gone', () => {
    expect(route({ startsAt, friends: [] })).toEqual({ screen: 'home' });
    expect(route(null)).toEqual({ screen: 'home' });
  });

  it('leads home when the Meetup was moved to a later day', () => {
    expect(route({ startsAt: new Date(2026, 11, 29, 0, 30), friends: [martin] })).toEqual({
      screen: 'home',
    });
  });
});
