import { act, render } from '@testing-library/react-native';

import { getMeetup } from '@/db/meetups';

import { NotificationTaps } from '../NotificationTaps';

const mockRouter = { push: jest.fn(), dismissTo: jest.fn() };
let mockPathname = '/';
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  usePathname: () => mockPathname,
}));
const mockDb = {};
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
jest.mock('@/db/meetups', () => ({ getMeetup: jest.fn() }));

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

it.each([
  '/capture',
  '/write',
  '/relation',
  '/meetup/new',
  '/meetup/m-2/edit',
  '/friend/f-1/rename',
])('does not leave %s for Home, where something may be typed', async (pathname) => {
  jest.mocked(getMeetup).mockResolvedValue(null);
  mockPathname = pathname;
  await render(<NotificationTaps />);
  await tap();
  expect(mockRouter.dismissTo).not.toHaveBeenCalled();
});

it('ignores a notification that is not ours', async () => {
  await render(<NotificationTaps />);
  await tap({ kind: 'backup' });
  expect(getMeetup).not.toHaveBeenCalled();
  expect(mockRouter.push).not.toHaveBeenCalled();
  expect(mockRouter.dismissTo).not.toHaveBeenCalled();
});
