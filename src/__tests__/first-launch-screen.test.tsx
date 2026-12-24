import { act, fireEvent, render, screen } from '@testing-library/react-native';

import IndexScreen from '../../app/index';
import { isEmptyNotebook } from '@/db/notebook';
import { isFirstLaunchDone, markFirstLaunchDone } from '@/db/settings';
import type { SqlDatabase } from '@/db/tx';
import { checkFirstLaunch } from '@/firstLaunch';

const mockRouter = { navigate: jest.fn(), push: jest.fn() };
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
jest.mock('@/db/notebook', () => ({ isEmptyNotebook: jest.fn() }));
jest.mock('@/db/settings', () => ({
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

it('starts fresh, to Home', async () => {
  await launch({ empty: true, done: false });
  expect(screen.queryByTestId('home-screen')).toBeNull();
  await fireEvent.press(screen.getByTestId('welcome-start'));
  expect(screen.getByTestId('home-screen')).toBeOnTheScreen();
  expect(markFirstLaunchDone).toHaveBeenCalledWith(mockDb);
});

it('still starts when that cannot be stored', async () => {
  jest.mocked(markFirstLaunchDone).mockRejectedValue(new Error('disk'));
  await launch({ empty: true, done: false });
  await act(async () => fireEvent.press(screen.getByTestId('welcome-start')));
  expect(screen.getByTestId('home-screen')).toBeOnTheScreen();
});

it('opens Restore, and is still there behind it', async () => {
  await launch({ empty: true, done: false });
  await fireEvent.press(screen.getByTestId('welcome-restore'));
  expect(mockRouter.navigate).toHaveBeenCalledWith('/restore');
  expect(screen.getByTestId('welcome-screen')).toBeOnTheScreen();
  expect(markFirstLaunchDone).not.toHaveBeenCalled();
});

it.each([
  ['has Friends', { empty: false, done: false }],
  ['is empty, but was started before', { empty: true, done: true }],
])('shows Home when the notebook %s', async (_, notebook) => {
  await launch(notebook);
  expect(screen.getByTestId('home-screen')).toBeOnTheScreen();
});
