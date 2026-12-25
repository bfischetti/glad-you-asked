import { act, render } from '@testing-library/react-native';
import { useEffect } from 'react';

import { getFriend } from '@/db/friends';
import { getMeetup } from '@/db/meetups';

import type { SqlDatabase } from '@/db/tx';
import { loadAppLock, lock, phoneStateChanged, unlock, useAppLock } from '@/security/appLock';

import { NotificationTaps } from '../NotificationTaps';

const mockRouter = { push: jest.fn(), dismissTo: jest.fn(), setParams: jest.fn() };
let mockPathname = '/';
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  usePathname: () => mockPathname,
}));
const mockDb = {};
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
jest.mock('@/db/meetups', () => ({ getMeetup: jest.fn() }));
jest.mock('@/db/friends', () => ({ getFriend: jest.fn() }));

/** The phone's last tap, as expo-notifications keeps it. */
const mockTaps = { last: null as unknown, listeners: new Set<() => void>() };
jest.mock('expo-notifications', () => {
  const { useSyncExternalStore } = jest.requireActual<typeof import('react')>('react');
  return {
    useLastNotificationResponse: () =>
      useSyncExternalStore(
        (listener) => {
          mockTaps.listeners.add(listener);
          return () => mockTaps.listeners.delete(listener);
        },
        () => mockTaps.last,
      ),
    clearLastNotificationResponse: () => mockSetLast(null),
  };
});
const mockSetLast = (last: unknown) => {
  mockTaps.last = last;
  mockTaps.listeners.forEach((listener) => listener());
};
const response = (data: unknown, date = 1) => ({
  notification: { date, request: { identifier: 'm-1:before', content: { data } } },
});
const before = { kind: 'before', meetupId: 'm-1' };
const tap = (data: unknown = before, date = 1) =>
  act(async () => mockSetLast(response(data, date)));

const martin = { id: 'f-1', name: 'Martín' };
const lucia = { id: 'f-2', name: 'Lucía' };
const attending = (...friends: { id: string; name: string }[]) =>
  jest.mocked(getMeetup).mockResolvedValue({
    id: 'm-1',
    startsAt: new Date(2026, 11, 28, 20),
    place: null,
    friends,
  });
const martinsBrief = { pathname: '/friend/[id]', params: { id: 'f-1', name: 'Martín' } };
const combinedBrief = { pathname: '/meetup/[id]/brief', params: { id: 'm-1' } };

beforeEach(() => {
  jest.clearAllMocks();
  mockTaps.last = null;
  mockPathname = '/';
  attending(martin);
});

it('opens the Brief when the tap started the app, and only once', async () => {
  mockTaps.last = response(before);
  await render(<NotificationTaps />);
  expect(mockRouter.push).toHaveBeenCalledWith(martinsBrief);
  expect(mockTaps.last).toBeNull();
  // The same tap again, from the listener.
  await tap();
  expect(mockRouter.push).toHaveBeenCalledTimes(1);
});

it('opens it while the app is running, for every new notification', async () => {
  await render(<NotificationTaps />);
  expect(mockRouter.push).not.toHaveBeenCalled();
  await tap();
  expect(mockRouter.push).toHaveBeenLastCalledWith(martinsBrief);
  attending(martin, lucia);
  await tap(before, 2);
  expect(mockRouter.push).toHaveBeenLastCalledWith(combinedBrief);
});

it('does not open a second copy of the screen already on show', async () => {
  mockPathname = '/friend/f-1';
  const { rerender } = await render(<NotificationTaps />);
  await tap();
  attending(martin, lucia);
  mockPathname = '/meetup/m-1/brief';
  await rerender(<NotificationTaps />);
  await tap(before, 2);
  expect(mockRouter.push).not.toHaveBeenCalled();
});

it.each([
  ['is gone', () => jest.mocked(getMeetup).mockResolvedValue(null)],
  ['could not be read', () => jest.mocked(getMeetup).mockRejectedValue(new Error('disk'))],
])('goes Home when the Meetup %s', async (_, arrange) => {
  arrange();
  mockPathname = '/settings';
  await render(<NotificationTaps />);
  await tap();
  expect(mockRouter.dismissTo).toHaveBeenCalledWith('/');
  expect(mockRouter.push).not.toHaveBeenCalled();
});

describe('the reminder of an Important date', () => {
  const reminder = { kind: 'date', friendId: 'f-1' };
  const scrollToDates = expect.any(String);
  beforeEach(() => {
    jest
      .mocked(getFriend)
      .mockResolvedValue({ ...martin, archived: false, lastInTouch: null, hasNotes: false });
  });

  it('opens the Brief at its Important dates', async () => {
    await render(<NotificationTaps />);
    await tap(reminder);
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/friend/[id]',
      params: { id: 'f-1', name: 'Martín', scrollToDates },
    });
  });

  it('scrolls there each time if that Brief is already open', async () => {
    mockPathname = '/friend/f-1';
    await render(<NotificationTaps />);
    await tap(reminder);
    await tap(reminder, 2);
    expect(mockRouter.push).not.toHaveBeenCalled();
    const [first, second] = mockRouter.setParams.mock.calls.map(([params]) => params);
    expect(first).toEqual({ id: 'f-1', name: 'Martín', scrollToDates });
    expect(second.scrollToDates).not.toBe(first.scrollToDates);
  });

  it('waits while one is being written, and goes Home when the Friend is gone', async () => {
    mockPathname = '/important-date';
    jest.mocked(getFriend).mockResolvedValue(null);
    const { rerender } = await render(<NotificationTaps />);
    await tap(reminder);
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
    mockPathname = '/';
    await rerender(<NotificationTaps />);
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/');
  });
});

describe('while the app is locked', () => {
  beforeEach(() => {
    // Before the taps of the tests above have let go.
    jest.useFakeTimers();
    lock();
  });
  afterEach(() => {
    unlock();
    jest.useRealTimers();
  });

  /** How many screens the lock screen waits for. */
  let opening = 0;
  let others = 0;
  function Watch() {
    const state = useAppLock();
    useEffect(() => {
      opening = state.opening;
    });
    return null;
  }

  it('opens the Brief after unlocking, with the lock screen up until it is there', async () => {
    mockTaps.last = response(before);
    await render(
      <>
        <NotificationTaps />
        <Watch />
      </>,
    );
    expect(getMeetup).not.toHaveBeenCalled();
    expect(mockTaps.last).not.toBeNull();
    let read = (_: null) => {};
    jest.mocked(getMeetup).mockReturnValue(new Promise((done) => (read = done)));
    others = opening;
    await act(async () => unlock());
    expect(opening - others).toBe(1);
    await act(async () => read(null));
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/');
    expect(opening - others).toBe(1);
    await act(async () => jest.advanceTimersByTime(500));
    expect(opening - others).toBe(0);
  });

  it('does not keep the lock screen up for a tap that waits for a form', async () => {
    mockPathname = '/capture';
    mockTaps.last = response(before);
    await render(
      <>
        <NotificationTaps />
        <Watch />
      </>,
    );
    others = opening;
    await act(async () => unlock());
    expect(opening - others).toBe(0);
    expect(mockRouter.push).not.toHaveBeenCalled();
  });
});

describe('on the way back to the app', () => {
  /** A `setting` table with only App lock in it. */
  const appLock = (value: 'on' | 'off') =>
    loadAppLock({ getFirstAsync: async () => ({ value }) } as unknown as SqlDatabase);
  afterEach(() => appLock('off'));

  // iOS reports the tap before the app is active, which is when it locks.
  it.each([
    ['locks', true],
    ['does not lock', false],
  ])('waits to see whether the app locks, when it %s', async (_, locks) => {
    await appLock('on');
    await render(<NotificationTaps />);
    await act(async () => {
      unlock();
      phoneStateChanged('background');
    });
    await tap();
    expect(getMeetup).not.toHaveBeenCalled();
    await act(async () => phoneStateChanged('active', locks));
    expect(mockRouter.push).toHaveBeenCalledTimes(locks ? 0 : 1);
    await act(async () => unlock());
    expect(mockRouter.push).toHaveBeenCalledTimes(1);
  });

  it('does not wait while App lock is off', async () => {
    await render(<NotificationTaps />);
    await act(async () => phoneStateChanged('inactive'));
    await tap();
    expect(mockRouter.push).toHaveBeenCalledWith(martinsBrief);
    await act(async () => phoneStateChanged('active', true));
  });
});

describe('while the owner is writing', () => {
  const forms = [
    '/capture',
    '/write',
    '/relation',
    '/recovery-phrase/new',
    '/recovery-phrase/confirm',
    '/restore',
    '/restore/phrase',
    '/settings/backup/phrase',
    '/meetup/new',
    '/meetup/m-2/edit',
    '/friend/f-1/rename',
  ];

  it.each(forms)('waits until %s closes, then opens the Brief once', async (form) => {
    mockPathname = form;
    const { rerender } = await render(<NotificationTaps />);
    await tap();
    expect(mockRouter.push).not.toHaveBeenCalled();
    mockPathname = '/';
    await rerender(<NotificationTaps />);
    expect(mockRouter.push).toHaveBeenCalledTimes(1);
    expect(mockRouter.push).toHaveBeenCalledWith(martinsBrief);

    mockPathname = '/capture';
    await rerender(<NotificationTaps />);
    mockPathname = '/';
    await rerender(<NotificationTaps />);
    expect(mockRouter.push).toHaveBeenCalledTimes(1);
  });

  it('keeps waiting when one form leads to the next', async () => {
    mockPathname = '/write';
    const { rerender } = await render(<NotificationTaps />);
    await tap();
    mockPathname = '/capture';
    await rerender(<NotificationTaps />);
    expect(mockRouter.push).not.toHaveBeenCalled();
    mockPathname = '/';
    await rerender(<NotificationTaps />);
    expect(mockRouter.push).toHaveBeenCalledWith(martinsBrief);
  });

  it('reads the Meetup only then, and stays on its Brief if that is where the form was', async () => {
    mockPathname = '/capture';
    const { rerender } = await render(<NotificationTaps />);
    await tap();
    expect(getMeetup).not.toHaveBeenCalled();
    attending(martin, lucia);
    mockPathname = '/meetup/m-1/brief';
    await rerender(<NotificationTaps />);
    expect(getMeetup).toHaveBeenCalledTimes(1);
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(mockTaps.last).toBeNull();
  });

  it('waits too when the form opens while the Meetup is being read', async () => {
    let finish = () => {};
    const read = getMeetup(mockDb as never, 'm-1');
    jest.mocked(getMeetup).mockReturnValueOnce(
      new Promise((resolve) => {
        finish = () => resolve(read);
      }),
    );
    const { rerender } = await render(<NotificationTaps />);
    await tap();
    mockPathname = '/capture';
    await rerender(<NotificationTaps />);
    await act(async () => finish());
    expect(mockRouter.push).not.toHaveBeenCalled();
    mockPathname = '/';
    await rerender(<NotificationTaps />);
    expect(mockRouter.push).toHaveBeenCalledTimes(1);
  });

  it('does not go Home for a deleted Meetup until the form closes', async () => {
    jest.mocked(getMeetup).mockResolvedValue(null);
    mockPathname = '/capture';
    const { rerender } = await render(<NotificationTaps />);
    await tap();
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
    mockPathname = '/friend/f-1';
    await rerender(<NotificationTaps />);
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/');
  });
});

it('opens Capture for the Meetup from the after notification, once no form is open', async () => {
  jest.mocked(getMeetup).mockResolvedValue({
    id: 'm-1',
    startsAt: new Date(Date.now() - 3 * 3600 * 1000),
    place: null,
    friends: [martin, lucia],
  });
  mockPathname = '/capture';
  const { rerender } = await render(<NotificationTaps />);
  await tap({ kind: 'after', meetupId: 'm-1' });
  expect(mockRouter.push).not.toHaveBeenCalled();
  mockPathname = '/';
  await rerender(<NotificationTaps />);
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: '/capture',
    params: { meetupId: 'm-1' },
  });
});

it('ignores a notification that is not ours', async () => {
  await render(<NotificationTaps />);
  await tap({ kind: 'backup' });
  expect(getMeetup).not.toHaveBeenCalled();
  expect(mockRouter.push).not.toHaveBeenCalled();
  expect(mockRouter.dismissTo).not.toHaveBeenCalled();
});
