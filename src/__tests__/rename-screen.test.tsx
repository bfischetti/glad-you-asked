import { fireEvent, render, screen } from '@testing-library/react-native';

import RenameFriendScreen from '../../app/friend/[id]/rename';
import { listFriends, renameFriend, type FriendListItem } from '@/db/friends';
import { refreshNotificationsForFriend } from '@/notifications/reminders';

const mockRouter = { back: jest.fn(), dismissTo: jest.fn() };
const mockNavigation = { isFocused: jest.fn(() => true) };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useNavigation: () => mockNavigation,
  useLocalSearchParams: () => ({ id: 'f-1' }),
}));
const mockDb = {};
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('@/ui/haptics', () => ({ haptic: jest.fn() }));
jest.mock('@/db/friends', () => ({ listFriends: jest.fn(), renameFriend: jest.fn() }));
jest.mock('@/notifications/reminders', () => ({ refreshNotificationsForFriend: jest.fn() }));

const friend = (id: string, name: string, archived = false): FriendListItem => ({
  id,
  name,
  archived,
  lastInTouch: null,
  hasNotes: false,
});

beforeEach(() => {
  jest.clearAllMocks();
  mockNavigation.isFocused.mockReturnValue(true);
  jest.mocked(listFriends).mockResolvedValue([friend('f-1', 'Martin'), friend('f-2', 'Lucía')]);
  jest.mocked(renameFriend).mockResolvedValue();
  jest.mocked(refreshNotificationsForFriend).mockResolvedValue();
});

const open = async () => {
  await render(<RenameFriendScreen />);
  return screen.findByTestId('rename-name');
};
const type = (text: string) => fireEvent.changeText(screen.getByTestId('rename-name'), text);
const pressSave = () => fireEvent.press(screen.getByTestId('rename-save'));

it('starts from the current name, selected, and saves the new one tidied', async () => {
  const input = await open();
  expect(screen.getByText('Rename friend')).toBeOnTheScreen();
  expect(input).toHaveAccessibleName('Name');
  expect(input.props).toMatchObject({
    value: 'Martin',
    autoFocus: true,
    selectTextOnFocus: true,
  });
  await type(' Martín ');
  await pressSave();
  expect(renameFriend).toHaveBeenCalledWith(mockDb, 'f-1', 'Martín');
  expect(refreshNotificationsForFriend).toHaveBeenCalledWith(mockDb, 'f-1');
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
});

it.each([
  ['empty', ''],
  ['only spaces', '  '],
  ['unchanged', ' Martin '],
])('cannot save a name that is %s, by button or Return', async (_, text) => {
  const input = await open();
  await type(text);
  expect(screen.getByTestId('rename-save')).toBeDisabled();
  await fireEvent(input, 'submitEditing');
  expect(renameFriend).not.toHaveBeenCalled();
});

it('points out a Friend with the same name, but still saves it', async () => {
  await open();
  await type('lucia');
  expect(
    screen.getByText("You already have a friend called Lucía. Names can repeat; there's no merge."),
  ).toBeOnTheScreen();
  await fireEvent(screen.getByTestId('rename-name'), 'submitEditing');
  expect(renameFriend).toHaveBeenCalledWith(mockDb, 'f-1', 'lucia');
});

it('keeps the text when saving fails, and can try again', async () => {
  jest.mocked(renameFriend).mockRejectedValueOnce(new Error('disk'));
  await open();
  await type('Martín');
  await pressSave();
  expect(await screen.findByText("Couldn't rename Martin. Try again.")).toBeOnTheScreen();
  expect(screen.getByTestId('rename-name').props.value).toBe('Martín');
  expect(refreshNotificationsForFriend).not.toHaveBeenCalled();
  expect(mockRouter.back).not.toHaveBeenCalled();
  await pressSave();
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
});

it('still closes when the notifications could not be updated', async () => {
  jest.mocked(refreshNotificationsForFriend).mockRejectedValue(new Error('no'));
  await open();
  await type('Martín');
  await pressSave();
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
});

it('saves and closes once, however often Return, Save or Cancel follow', async () => {
  const input = await open();
  await type('Martín');
  await fireEvent(input, 'submitEditing');
  await fireEvent(input, 'submitEditing');
  await pressSave();
  await fireEvent.press(screen.getByTestId('modal-close'));
  expect(renameFriend).toHaveBeenCalledTimes(1);
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
});

it('does not close the Brief when the owner left while it was saving', async () => {
  let finish = () => {};
  jest.mocked(renameFriend).mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
  await open();
  await type('Martín');
  await pressSave();
  mockNavigation.isFocused.mockReturnValue(false);
  finish();
  await screen.findByTestId('rename-name');
  expect(mockRouter.back).not.toHaveBeenCalled();
});

it('cancels without saving', async () => {
  await open();
  await type('Martín');
  await fireEvent.press(screen.getByTestId('modal-close'));
  expect(renameFriend).not.toHaveBeenCalled();
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
});

it('says so when the Friend is gone', async () => {
  jest.mocked(listFriends).mockResolvedValue([friend('f-2', 'Lucía')]);
  await render(<RenameFriendScreen />);
  expect(await screen.findByText("This friend isn't in your notebook any more.")).toBeOnTheScreen();
  expect(screen.queryByTestId('rename-save')).toBeNull();
});
