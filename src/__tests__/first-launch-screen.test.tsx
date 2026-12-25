import { act, fireEvent, render, screen } from '@testing-library/react-native';

import IndexScreen from '../../app/index';
import { deleteAllPhrases } from '@/backup/phraseStore';
import { isEmptyNotebook } from '@/db/notebook';
import { isFirstLaunchDone, markFirstLaunchDone } from '@/db/settings';
import type { SqlDatabase } from '@/db/tx';
import { checkFirstLaunch } from '@/firstLaunch';

const mockRouter = { push: jest.fn() };
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useRouter: () => mockRouter,
  useFocusEffect: () => {},
}));
const mockDb = {};
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual<object>('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/notifications/reminders', () => ({ cancelReminders: async () => {} }));
jest.mock('@/backup/phraseStore', () => ({ deleteAllPhrases: jest.fn(async () => {}) }));
jest.mock('@/db/notebook', () => ({ isEmptyNotebook: jest.fn() }));
jest.mock('@/db/settings', () => ({
  getPhraseSlot: async () => null,
  getUnfinishedPhrase: async () => null,
  isFirstLaunchDone: jest.fn(),
  markFirstLaunchDone: jest.fn(),
}));

/** The app opens. */
async function launch({ empty, done }: { empty: boolean; done: boolean }) {
  jest.mocked(isEmptyNotebook).mockResolvedValue(empty);
  jest.mocked(isFirstLaunchDone).mockResolvedValue(done);
  await checkFirstLaunch(mockDb as SqlDatabase);
  await render(<IndexScreen />);
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(markFirstLaunchDone).mockResolvedValue();
});

it('gets started, to Home', async () => {
  await launch({ empty: true, done: false });
  expect(screen.queryByTestId('home-screen')).toBeNull();
  await act(async () => fireEvent.press(screen.getByTestId('welcome-start')));
  expect(screen.getByTestId('home-screen')).toBeOnTheScreen();
  expect(markFirstLaunchDone).toHaveBeenCalledWith(mockDb);
});

it('opens Home only once a phrase left by a deleted app is cleared', async () => {
  let cleared = () => {};
  jest
    .mocked(deleteAllPhrases)
    .mockReturnValueOnce(new Promise((done) => (cleared = () => done(undefined))));
  await launch({ empty: true, done: false });
  await act(async () => fireEvent.press(screen.getByTestId('welcome-start')));
  expect(screen.getByTestId('welcome-screen')).toBeOnTheScreen();
  expect(markFirstLaunchDone).not.toHaveBeenCalled();
  await act(async () => cleared());
  expect(screen.getByTestId('home-screen')).toBeOnTheScreen();
  expect(markFirstLaunchDone).toHaveBeenCalledWith(mockDb);
});

it('still starts when that cannot be stored', async () => {
  jest.mocked(markFirstLaunchDone).mockRejectedValue(new Error('disk'));
  await launch({ empty: true, done: false });
  await act(async () => fireEvent.press(screen.getByTestId('welcome-start')));
  expect(screen.getByTestId('home-screen')).toBeOnTheScreen();
});

it('offers only to get started: no Restore, and nothing about accounts', async () => {
  await launch({ empty: true, done: false });
  expect(screen.getByRole('header', { name: 'Glad You Asked' })).toBeOnTheScreen();
  expect(
    screen.getByText(
      'Write down what your friends tell you, and read it before you see them again.',
    ),
  ).toBeOnTheScreen();
  expect(screen.getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual([
    'Get started',
  ]);
  expect(screen.queryByText(/account|restore/i)).toBeNull();
});

it.each([
  ['has Friends', { empty: false, done: false }],
  ['is empty, but was started before', { empty: true, done: true }],
])('shows Home when the notebook %s', async (_, notebook) => {
  await launch(notebook);
  expect(screen.getByTestId('home-screen')).toBeOnTheScreen();
});
