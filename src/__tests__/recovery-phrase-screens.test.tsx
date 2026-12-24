import { act, fireEvent, render, screen } from '@testing-library/react-native';
import {
  allowScreenCaptureAsync,
  disableAppSwitcherProtectionAsync,
  enableAppSwitcherProtectionAsync,
  preventScreenCaptureAsync,
} from 'expo-screen-capture';
import { Alert, AppState, BackHandler, Dimensions, Platform } from 'react-native';

import RecoveryPhraseLayout from '../../app/recovery-phrase/_layout';
import ConfirmPhraseScreen from '../../app/recovery-phrase/confirm';
import NewPhraseScreen from '../../app/recovery-phrase/new';
import { startWithNewPhrase } from '@/backup/backups';
import { getBackupMode } from '@/db/settings';
import { haptic } from '@/ui/haptics';

const mockRouter = { navigate: jest.fn(), back: jest.fn(), dismissTo: jest.fn() };
/** The step on show, in place of the navigator. */
let mockStep: 'new' | 'confirm' = 'new';
/** Told whether iOS lets the owner swipe back, on every render. */
const mockSwipeBack = jest.fn();
const mockSteps = { new: () => <NewPhraseScreen />, confirm: () => <ConfirmPhraseScreen /> };
jest.mock('expo-router', () => ({
  Stack: ({ screenOptions }: { screenOptions: { gestureEnabled: boolean } }) => {
    mockSwipeBack(screenOptions.gestureEnabled);
    return mockSteps[mockStep]();
  },
  useRouter: () => mockRouter,
}));
const mockDb = {};
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual<object>('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
// Asks for words 3, 7 and 11.
let mockByte = 0;
jest.mock('expo-crypto', () => ({
  getRandomBytes: (length: number) =>
    length === 1 ? Uint8Array.of([2, 6, 10][mockByte++ % 3]!) : new Uint8Array(length).fill(7),
}));
jest.mock('expo-screen-capture', () => ({
  preventScreenCaptureAsync: jest.fn(async () => {}),
  allowScreenCaptureAsync: jest.fn(async () => {}),
  enableAppSwitcherProtectionAsync: jest.fn(async () => {}),
  disableAppSwitcherProtectionAsync: jest.fn(async () => {}),
}));
const mockShowSnackbar = jest.fn();
jest.mock('@/ui/SnackbarHost', () => ({ useSnackbar: () => mockShowSnackbar }));
jest.mock('@/ui/haptics', () => ({ haptic: jest.fn() }));
jest.mock('@/backup/localBackupTarget', () => ({ localBackupTarget: {} }));
jest.mock('@/db/settings', () => ({ getBackupMode: jest.fn() }));
jest.mock('@/backup/backups', () => ({ startWithNewPhrase: jest.fn() }));

const word = (position: number) =>
  String(screen.getByTestId(`phrase-word-${position}`).props.accessibilityLabel).split(', ')[1]!;
const field = (position: number) => screen.getByTestId(`phrase-check-${position}`);
const answer = (text: string) => {
  const buttons = jest.mocked(Alert.alert).mock.lastCall![2]!;
  return act(async () => buttons.find((button) => button.text === text)!.onPress!());
};

/** Reads the words on step 1, then goes on to step 2 of the same flow. */
async function check() {
  mockStep = 'new';
  const view = await render(<RecoveryPhraseLayout />);
  const words = Array.from({ length: 12 }, (_, i) => word(i + 1));
  mockStep = 'confirm';
  await view.rerender(<RecoveryPhraseLayout />);
  const type = (position: number, text = words[position - 1]!) =>
    fireEvent.changeText(field(position), text);
  return { ...view, words, type };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockStep = 'new';
  mockByte = 0;
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest.mocked(startWithNewPhrase).mockResolvedValue();
  jest.mocked(getBackupMode).mockResolvedValue(null);
});
afterEach(() => jest.restoreAllMocks());

describe('Step 1', () => {
  it('shows 12 numbered words, each read as one, and goes on to the check', async () => {
    await render(<RecoveryPhraseLayout />);
    const labels = screen
      .getAllByTestId(/^phrase-word-/)
      .map((row) => String(row.props.accessibilityLabel));
    expect(labels).toHaveLength(12);
    labels.forEach((label, i) => expect(label).toMatch(new RegExp(`^Word ${i + 1}, [a-z]+$`)));
    expect(screen.getByText(/^These 12 words are the only way/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('phrase-continue'));
    expect(mockRouter.navigate).toHaveBeenCalledWith('/recovery-phrase/confirm');
    expect(startWithNewPhrase).not.toHaveBeenCalled();
  });

  it('has one column when large text could break a word in two', async () => {
    const window = Dimensions.get('window');
    const columns = () => new Set(screen.getAllByTestId(/^phrase-word-/).map((row) => row.parent));
    Dimensions.set({ window: { ...window, fontScale: 1.3 } });
    const { unmount } = await render(<RecoveryPhraseLayout />);
    expect(columns().size).toBe(2);
    await unmount();
    Dimensions.set({ window: { ...window, fontScale: 1.4 } });
    await render(<RecoveryPhraseLayout />);
    expect(columns().size).toBe(1);
    await act(async () => Dimensions.set({ window }));
  });

  it('starts every word at the same place with large text, after one digit or two', async () => {
    const window = Dimensions.get('window');
    Dimensions.set({ window: { ...window, fontScale: 2 } });
    await render(<RecoveryPhraseLayout />);
    for (const position of ['9', '10']) {
      expect(screen.getByText(position)).toHaveStyle({ minWidth: 48 });
    }
    await act(async () => Dimensions.set({ window }));
  });
});

describe('Step 2', () => {
  it('asks for three words and turns on with the phrase that was shown', async () => {
    const { words, type } = await check();
    const button = () => screen.getByTestId('phrase-confirm');
    expect(screen.getAllByTestId(/^phrase-check-\d/)).toHaveLength(3);
    expect(button()).toBeDisabled();
    await type(3, ` ${words[2]!.toUpperCase()} `);
    await type(7);
    expect(button()).toBeDisabled();
    await type(11);
    await fireEvent.press(button());
    expect(startWithNewPhrase).toHaveBeenCalledWith(mockDb, expect.anything(), words.join(' '));
    expect(mockShowSnackbar).toHaveBeenCalledWith('Backups are on');
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/settings/backup');
  });

  it('marks only the wrong words, until they are changed', async () => {
    const { type } = await check();
    await type(3);
    await type(7, 'wintr');
    await type(11, 'wrong');
    await fireEvent.press(screen.getByTestId('phrase-confirm'));
    expect(startWithNewPhrase).not.toHaveBeenCalled();
    expect(haptic).toHaveBeenCalledWith('error');
    expect(screen.queryByText("That isn't word 3.")).toBeNull();
    expect(screen.getByText("That isn't word 7.")).toBeOnTheScreen();
    expect(screen.getByText("That isn't word 11.")).toBeOnTheScreen();
    expect(field(7).props.accessibilityLabel).toBe(
      "Word 7 of your recovery phrase. That isn't word 7.",
    );
    await type(7);
    expect(screen.queryByText("That isn't word 7.")).toBeNull();
    expect(screen.getByText("That isn't word 11.")).toBeOnTheScreen();
  });

  it('submits with Return on the last word, not before', async () => {
    const { type } = await check();
    for (const position of [3, 7, 11]) await type(position);
    await fireEvent(field(3), 'submitEditing');
    expect(startWithNewPhrase).not.toHaveBeenCalled();
    await fireEvent(field(11), 'submitEditing');
    expect(startWithNewPhrase).toHaveBeenCalledTimes(1);
  });

  it('stays with the words typed when the first backup fails, and tries the same phrase', async () => {
    jest.mocked(startWithNewPhrase).mockRejectedValueOnce(new Error('full'));
    const { words, type } = await check();
    for (const position of [3, 7, 11]) await type(position);
    await fireEvent.press(screen.getByTestId('phrase-confirm'));
    expect(screen.getByText("Couldn't make a backup. Try again.")).toBeOnTheScreen();
    expect(field(3).props.value).toBe(words[2]);
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(jest.mocked(startWithNewPhrase).mock.calls.map(([, , phrase]) => phrase)).toEqual([
      words.join(' '),
      words.join(' '),
    ]);
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/settings/backup');
  });

  it("doesn't let the keyboard suggest, correct or fill in the words", async () => {
    await check();
    expect(field(3).props).toMatchObject({
      autoCorrect: false,
      spellCheck: false,
      autoCapitalize: 'none',
      autoComplete: 'off',
    });
  });

  it('goes back to the same words without asking', async () => {
    const { words, rerender } = await check();
    await fireEvent.press(screen.getByTestId('modal-back'));
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    mockStep = 'new';
    await rerender(<RecoveryPhraseLayout />);
    expect(word(1)).toBe(words[0]);
  });
});

describe.each([
  [null, 'Turn on backups', 'Backups are on', '/settings/backup/mode'],
  ['plain', 'Encrypt new backups', 'New backups will be encrypted', '/settings/backup/mode'],
  ['encrypted', 'Use new phrase', 'Your new recovery phrase is in use.', '/settings/backup'],
] as const)('With backups in mode %s', (mode, button, message, stopsAt) => {
  beforeEach(() => jest.mocked(getBackupMode).mockResolvedValue(mode));

  it('says what step 2 does, and that it was done', async () => {
    const { type } = await check();
    for (const position of [3, 7, 11]) await type(position);
    await fireEvent.press(screen.getByRole('button', { name: button }));
    expect(mockShowSnackbar.mock.calls).toEqual([[message]]);
  });

  it('goes back to where it was opened when stopped', async () => {
    await render(<RecoveryPhraseLayout />);
    await fireEvent.press(screen.getByTestId('modal-close'));
    await answer('Stop');
    expect(mockRouter.dismissTo.mock.calls).toEqual([[stopsAt]]);
  });
});

describe('Leaving', () => {
  it('asks first, and stays on "Keep going"', async () => {
    await render(<RecoveryPhraseLayout />);
    await fireEvent.press(screen.getByTestId('modal-close'));
    expect(jest.mocked(Alert.alert).mock.lastCall![0]).toBe('Stop setting this up?');
    await answer('Keep going');
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('modal-close'));
    await answer('Stop');
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/settings/backup/mode');
    expect(startWithNewPhrase).not.toHaveBeenCalled();
  });

  it('asks on Android back, and not while the first backup is made', async () => {
    const listen = jest.spyOn(BackHandler, 'addEventListener');
    let finish = () => {};
    jest.mocked(startWithNewPhrase).mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const { type } = await check();
    const back = () => act(async () => void (listen.mock.lastCall![1] as () => unknown)());
    await back();
    expect(Alert.alert).toHaveBeenCalledTimes(1);
    await answer('Keep going');
    for (const position of [3, 7, 11]) await type(position);
    await fireEvent.press(screen.getByTestId('phrase-confirm'));
    await back();
    await fireEvent.press(screen.getByTestId('modal-close'));
    await fireEvent.press(screen.getByTestId('modal-back'));
    expect(Alert.alert).toHaveBeenCalledTimes(1);
    expect(mockRouter.back).not.toHaveBeenCalled();
    await act(async () => finish());
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/settings/backup');
    // Nor while the steps close: these words are in use now.
    await back();
    expect(Alert.alert).toHaveBeenCalledTimes(1);
  });

  it("can't be swiped back while the first backup is made, only before and after a failure", async () => {
    let fail = (_: Error) => {};
    jest.mocked(startWithNewPhrase).mockReturnValue(new Promise((_, reject) => (fail = reject)));
    const { type } = await check();
    for (const position of [3, 7, 11]) await type(position);
    expect(mockSwipeBack).toHaveBeenLastCalledWith(true);
    await fireEvent.press(screen.getByTestId('phrase-confirm'));
    expect(mockSwipeBack).toHaveBeenLastCalledWith(false);
    await act(async () => fail(new Error('full')));
    expect(mockSwipeBack).toHaveBeenLastCalledWith(true);
  });

  it('closes after the first backup even if step 1 is on show by then', async () => {
    let finish = () => {};
    jest.mocked(startWithNewPhrase).mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const { type, rerender } = await check();
    for (const position of [3, 7, 11]) await type(position);
    await fireEvent.press(screen.getByTestId('phrase-confirm'));
    mockStep = 'new';
    await rerender(<RecoveryPhraseLayout />);
    await fireEvent.press(screen.getByTestId('modal-close'));
    expect(Alert.alert).not.toHaveBeenCalled();
    await act(async () => finish());
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/settings/backup');
    await fireEvent.press(screen.getByTestId('modal-close'));
    expect(Alert.alert).not.toHaveBeenCalled();
  });
});

describe('In the app switcher', () => {
  it('covers the words on iOS while the app is not active', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    const listen = jest.spyOn(AppState, 'addEventListener');
    const { unmount } = await render(<RecoveryPhraseLayout />);
    expect(enableAppSwitcherProtectionAsync).toHaveBeenCalledWith(1);
    const change = listen.mock.calls.find(([event]) => event === 'change')![1];
    expect(screen.queryByTestId('privacy-cover')).toBeNull();
    await act(async () => change('inactive'));
    expect(screen.getByTestId('privacy-cover')).toBeOnTheScreen();
    await act(async () => change('active'));
    expect(screen.queryByTestId('privacy-cover')).toBeNull();
    await unmount();
    expect(disableAppSwitcherProtectionAsync).toHaveBeenCalledTimes(1);
  });

  it.each(['ios', 'android'] as const)('blocks screenshots on %s until it closes', async (os) => {
    jest.replaceProperty(Platform, 'OS', os);
    const { unmount } = await render(<RecoveryPhraseLayout />);
    expect(preventScreenCaptureAsync).toHaveBeenCalledTimes(1);
    expect(allowScreenCaptureAsync).not.toHaveBeenCalled();
    await unmount();
    expect(allowScreenCaptureAsync).toHaveBeenCalledTimes(1);
  });
});
