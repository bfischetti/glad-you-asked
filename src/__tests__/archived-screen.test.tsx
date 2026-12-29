import { fireEvent, render, screen } from '@testing-library/react-native';

import ArchivedFriendsScreen from '../../app/archived';
import HomeScreen from '../../app/index';
import { archiveFriend, listFriends, unarchiveFriend, type FriendListItem } from '@/db/friends';
import { SnackbarHost } from '@/ui/SnackbarHost';

const mockRouter = { push: jest.fn(), dismissTo: jest.fn() };
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    Stack: { Screen: () => null },
    useRouter: () => mockRouter,
    useFocusEffect: (effect: () => void | (() => void)) => {
      useEffect(() => effect(), [effect]);
    },
  };
});
const mockDb = {};
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
jest.mock('react-native-safe-area-context', () => {
  const { default: mock } = jest.requireActual('react-native-safe-area-context/jest/mock');
  return mock;
});
jest.mock('@/ui/haptics', () => ({ haptic: jest.fn() }));
jest.mock('@/notifications/reminders', () => ({
  cancelReminders: jest.fn(),
  friendUnarchived: jest.fn(async () => {}),
  refreshDateReminders: jest.fn(async () => {}),
}));
jest.mock('@/db/meetups', () => ({ listUpcomingMeetups: async () => [] }));
jest.mock('@/db/importantDates', () => ({ listActiveImportantDates: async () => [] }));
jest.mock('@/db/drafts', () => ({ listDrafts: async () => [] }));
jest.mock('@/db/friends', () => ({
  listFriends: jest.fn(),
  archiveFriend: jest.fn(),
  unarchiveFriend: jest.fn(),
}));

/** The notebook these screens read and write. */
let friends: FriendListItem[] = [];
const friend = (name: string, lastInTouch: string | null, archived = true): FriendListItem => ({
  id: `f-${name}`,
  name,
  archived,
  lastInTouch,
  hasNotes: lastInTouch !== null,
});
const setArchived = (archived: boolean) => async (_: unknown, id: string) => {
  friends = friends.map((f) => (f.id === id ? { ...f, archived } : f));
};

beforeEach(() => {
  jest.clearAllMocks();
  friends = [friend('Zoe', null), friend('Lucas', '2026-04-01'), friend('Ana', null, false)];
  jest.mocked(listFriends).mockImplementation(async () => friends);
  jest.mocked(archiveFriend).mockImplementation(setArchived(true));
  jest.mocked(unarchiveFriend).mockImplementation(setArchived(false));
});

const rows = () =>
  screen.queryAllByTestId(/^archived-row-/).map((row) => row.props.testID.slice(15));

async function openArchived() {
  await render(<ArchivedFriendsScreen />, { wrapper: SnackbarHost });
  await screen.findByTestId('archived-row-f-Lucas');
}

it('lists only Archived friends, by Last in touch, and opens their Brief', async () => {
  await openArchived();
  expect(rows()).toEqual(['Lucas', 'Zoe']);
  expect(
    screen.getByText("Archived friends don't show on Home or when you search to write."),
  ).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Lucas'));
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: '/friend/[id]',
    params: { id: 'f-Lucas', name: 'Lucas', from: 'archived' },
  });
});

it('unarchives in place, with Undo', async () => {
  await openArchived();
  await fireEvent.press(screen.getByRole('button', { name: 'Unarchive Lucas' }));
  expect(rows()).toEqual(['Zoe']);
  expect(screen.getByText('Lucas is back on Home')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Undo'));
  expect(rows()).toEqual(['Lucas', 'Zoe']);
});

it('says when the last one is gone, and stays', async () => {
  friends = [friend('Lucas', null)];
  await openArchived();
  await fireEvent.press(screen.getByRole('button', { name: 'Unarchive Lucas' }));
  expect(screen.getByText('No archived friends.')).toBeOnTheScreen();
  expect(mockRouter.dismissTo).not.toHaveBeenCalled();
});

it('keeps the row and says so when unarchiving fails', async () => {
  jest.mocked(unarchiveFriend).mockRejectedValueOnce(new Error('disk'));
  await openArchived();
  await fireEvent.press(screen.getByRole('button', { name: 'Unarchive Lucas' }));
  expect(rows()).toEqual(['Lucas', 'Zoe']);
  expect(screen.getByText("Couldn't update. Try again.")).toBeOnTheScreen();
});

it('can try again when the notebook could not be read', async () => {
  jest.mocked(listFriends).mockRejectedValueOnce(new Error('disk'));
  await render(<ArchivedFriendsScreen />, { wrapper: SnackbarHost });
  await fireEvent.press(await screen.findByText('Try again'));
  expect(await screen.findByText('Lucas')).toBeOnTheScreen();
});

it('updates Home while it is on show', async () => {
  // Undo of "Lucas is back on Home" pressed after going back Home does the same.
  await render(
    <>
      <HomeScreen />
      <ArchivedFriendsScreen />
    </>,
    { wrapper: SnackbarHost },
  );
  await screen.findByText('Show archived (2)');
  await fireEvent.press(screen.getByRole('button', { name: 'Unarchive Lucas' }));
  expect(screen.getByTestId('friend-row-f-Lucas')).toBeOnTheScreen();
  expect(screen.getByText('Show archived (1)')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Undo'));
  expect(screen.queryByTestId('friend-row-f-Lucas')).toBeNull();
});
