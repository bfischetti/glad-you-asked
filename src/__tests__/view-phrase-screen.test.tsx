import { act, render, screen } from '@testing-library/react-native';
import { preventScreenCaptureAsync } from 'expo-screen-capture';
import { AppState } from 'react-native';

import ViewPhraseScreen from '../../app/settings/backup/phrase';
import { getPhraseToShow, setPhraseToShow } from '@/settings/phraseToShow';

const mockRouter = { dismissTo: jest.fn() };
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useRouter: () => mockRouter,
}));
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual<object>('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-screen-capture', () => ({
  preventScreenCaptureAsync: jest.fn(async () => {}),
  allowScreenCaptureAsync: jest.fn(async () => {}),
  enableAppSwitcherProtectionAsync: jest.fn(async () => {}),
  disableAppSwitcherProtectionAsync: jest.fn(async () => {}),
}));

beforeEach(() => {
  jest.clearAllMocks();
  setPhraseToShow('lemon orbit winter cradle');
});
afterEach(() => jest.restoreAllMocks());

it('shows the words, blocks screenshots, and forgets the words when it closes', async () => {
  const { unmount } = await render(<ViewPhraseScreen />);
  expect(screen.getByLabelText('Word 1, lemon')).toBeOnTheScreen();
  expect(preventScreenCaptureAsync).toHaveBeenCalledTimes(1);
  expect(mockRouter.dismissTo).not.toHaveBeenCalled();
  await unmount();
  expect(getPhraseToShow()).toBeNull();
});

it('goes back to Backup, without words, once the app has been in the background', async () => {
  const listen = jest.spyOn(AppState, 'addEventListener');
  await render(<ViewPhraseScreen />);
  const change = (state: 'inactive' | 'background') =>
    act(async () => listen.mock.calls.forEach(([, listener]) => listener(state)));
  await change('inactive');
  expect(mockRouter.dismissTo).not.toHaveBeenCalled();
  await change('background');
  expect(screen.queryByTestId('phrase-word-1')).toBeNull();
  expect(mockRouter.dismissTo).toHaveBeenCalledWith('/settings/backup');
});

it('shows nothing when opened without the passcode, such as by a link', async () => {
  setPhraseToShow(null);
  await render(<ViewPhraseScreen />);
  expect(screen.queryByTestId('phrase-word-1')).toBeNull();
  expect(mockRouter.dismissTo).toHaveBeenCalledWith('/settings/backup');
});
