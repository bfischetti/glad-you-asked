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
  ])('ignores %j', (payload) => {
    expect(readNotificationData(payload)).toBeNull();
  });
});

describe('notificationRoute, before a Meetup', () => {
  const route = (friends: { id: string; name: string }[]) =>
    notificationRoute({ kind: 'before', meetupId: 'm-1' }, friends);

  it('leads to the Brief of the only Friend', () => {
    expect(route([martin])).toEqual({ screen: 'brief', friendId: 'f-1', name: 'Martín' });
  });

  it('leads to the Combined brief for several', () => {
    expect(route([martin, lucia])).toEqual({ screen: 'combinedBrief', meetupId: 'm-1' });
  });

  it('leads home when the Meetup is gone', () => {
    expect(route([])).toEqual({ screen: 'home' });
  });
});
