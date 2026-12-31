import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert, BackHandler } from 'react-native';

import RestoreLayout from '../../app/restore/_layout';
import ChooseBackupScreen from '../../app/restore/index';
import RestorePhraseScreen from '../../app/restore/phrase';
import { isPhraseInUse, restoreSnapshot } from '@/backup/backups';
import { localBackupTarget } from '@/backup/localBackupTarget';
import { pickBackupFile } from '@/backup/pickBackupFile';
import { countDrafts } from '@/db/drafts';
import { isEmptyNotebook, SCHEMA_VERSION } from '@/db/notebook';
import { getBackupMode } from '@/db/settings';
import { encodePayload, PAYLOAD_TABLES, type NotebookPayload } from '@/domain/notebookPayload';
import { deriveSnapshotKey, generateRecoveryPhrase } from '@/domain/recoveryPhrase';
import { encodeSnapshot, SnapshotError } from '@/domain/snapshot';
import { nodeAes } from '@/domain/testing/nodeAes';
import { notebookRestored } from '@/notifications/reminders';
import { haptic } from '@/ui/haptics';

/** The step on show, in place of the navigator. */
let mockStep: 'index' | 'phrase' = 'index';
const mockSwipeBack = jest.fn();
const mockSteps = { index: () => <ChooseBackupScreen />, phrase: () => <RestorePhraseScreen /> };
const mockRouter = {
  navigate: jest.fn(() => void (mockStep = 'phrase')),
  back: jest.fn(() => void (mockStep = 'index')),
  dismissTo: jest.fn(),
};
jest.mock('expo-router', () => ({
  Stack: ({ screenOptions }: { screenOptions: { gestureEnabled: boolean } }) => {
    mockSwipeBack(screenOptions.gestureEnabled);
    return mockSteps[mockStep]();
  },
  Redirect: () => null,
  useRouter: () => mockRouter,
}));
const mockDb = {};
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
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
jest.mock('@/i18n/device', () => ({
  deviceFormatContext: () => ({ locale: 'en-GB', uses24hourClock: true }),
}));
const mockShowSnackbar = jest.fn();
jest.mock('@/ui/SnackbarHost', () => ({ useSnackbar: () => mockShowSnackbar }));
jest.mock('@/ui/haptics', () => ({ haptic: jest.fn() }));
jest.mock('@/notifications/reminders', () => ({ notebookRestored: jest.fn() }));
jest.mock('@/db/drafts', () => ({ countDrafts: jest.fn(async () => 0) }));
jest.mock('@/db/settings', () => ({
  ...jest.requireActual<object>('@/db/settings'),
  getBackupMode: jest.fn(),
}));
jest.mock('@/db/notebook', () => ({
  ...jest.requireActual<object>('@/db/notebook'),
  isEmptyNotebook: jest.fn(),
}));
jest.mock('@/backup/backups', () => ({ isPhraseInUse: jest.fn(), restoreSnapshot: jest.fn() }));
jest.mock('expo-crypto', () => jest.requireActual<object>('@/backup/testing/expoCryptoAes'));
jest.mock('@/backup/pickBackupFile', () => ({ pickBackupFile: jest.fn() }));
jest.mock('@/backup/localBackupTarget', () => ({
  localBackupTarget: { listBackups: jest.fn(), download: jest.fn() },
}));

const createdAt = new Date();
createdAt.setHours(14, 32, 0, 0);
const earlier = new Date(2020, 11, 12, 9, 10);
const phraseFrom = (byte: number) =>
  generateRecoveryPhrase((length) => new Uint8Array(length).fill(byte));
const phrase = phraseFrom(1);
const payload: NotebookPayload = {
  schemaVersion: SCHEMA_VERSION,
  tables: Object.fromEntries(
    PAYLOAD_TABLES.map((table) => [table, []]),
  ) as unknown as NotebookPayload['tables'],
};
const snapshot = (words: string | null, schemaVersion = SCHEMA_VERSION) =>
  encodeSnapshot({
    payload: encodePayload(payload),
    createdAt,
    schemaVersion,
    appVersion: '1.0.0',
    encryption: words
      ? {
          key: deriveSnapshotKey(words),
          randomBytes: (length) => new Uint8Array(length),
          aes: nodeAes,
        }
      : undefined,
  });

/** As a test version from before format version 2 wrote it: refused by its header alone. */
const oldEncrypted = async () => {
  const file = await snapshot(phrase);
  file[7] = 1;
  return file;
};

const answer = (text: string) => {
  const buttons = jest.mocked(Alert.alert).mock.lastCall![2]!;
  return act(async () => buttons.find((button) => button.text === text)!.onPress!());
};
const message = () => jest.mocked(Alert.alert).mock.lastCall![1];
const phraseField = () => screen.getByTestId('restore-phrase');
const next = () => screen.getByTestId('restore-continue');

/** Opens the first step with this in the file picker. */
async function open(file: Uint8Array | null = null) {
  jest.mocked(pickBackupFile).mockResolvedValue(file);
  const view = await render(<RestoreLayout />);
  return {
    ...view,
    /** Chooses the file, and shows the step it leads to. */
    choose: async () => {
      await fireEvent.press(screen.getByTestId('restore-file'));
      await view.rerender(<RestoreLayout />);
    },
    show: () => view.rerender(<RestoreLayout />),
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockStep = 'index';
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest.mocked(notebookRestored).mockResolvedValue();
  jest.mocked(isEmptyNotebook).mockResolvedValue(true);
  jest.mocked(isPhraseInUse).mockResolvedValue(false);
  jest.mocked(getBackupMode).mockResolvedValue(null);
  jest.mocked(restoreSnapshot).mockResolvedValue(true);
  jest.mocked(localBackupTarget.listBackups).mockResolvedValue([]);
});
afterEach(() => jest.restoreAllMocks());

describe('Choosing', () => {
  it('lists the backups on this phone, newest first, a damaged one too', async () => {
    const files: Record<string, Uint8Array> = {
      old: await snapshot(null),
      new: await snapshot(phrase),
      older: await oldEncrypted(),
      broken: Uint8Array.of(1),
    };
    jest.mocked(localBackupTarget.listBackups).mockResolvedValue([
      { name: 'old', createdAt: earlier },
      { name: 'new', createdAt },
      { name: 'broken', createdAt: new Date(2019, 0, 5, 8, 0) },
      { name: 'older', createdAt: new Date(2018, 0, 5, 8, 0) },
    ]);
    jest.mocked(localBackupTarget.download).mockImplementation(async (name) => files[name]!);
    await open();
    const rows = await screen.findAllByTestId(/^restore-backup-/);
    expect(rows.map((row) => row.props.accessibilityLabel)).toEqual([
      'Backup from today at 14:32, encrypted',
      'Backup from 12 Dec 2020 at 09:10, not encrypted',
      '5 Jan 2019 at 08:00',
      'Backup from 5 Jan 2018 at 08:00, encrypted',
    ]);
    await fireEvent.press(rows[2]!);
    expect(screen.getByText(/^That file isn't a Glad You Asked backup/)).toBeOnTheScreen();
    await fireEvent.press(rows[1]!);
    expect(restoreSnapshot).toHaveBeenCalledWith(mockDb, localBackupTarget, {
      payload,
      phrase: null,
      place: null,
    });
  });

  it('only offers a file when there are none, or they cannot be read', async () => {
    jest.mocked(localBackupTarget.listBackups).mockRejectedValue(new Error('disk'));
    await open();
    expect(screen.queryByText('On this phone')).toBeNull();
    expect(screen.getByTestId('restore-file')).toBeEnabled();
  });

  it('stays as it was when the picker is cancelled', async () => {
    const { choose } = await open(null);
    await choose();
    expect(haptic).not.toHaveBeenCalled();
    expect(screen.getByTestId('restore-file')).toBeEnabled();
  });

  const damaged = async () => {
    const file = await snapshot(null);
    file[file.length - 1]! ^= 1;
    return file;
  };
  it.each([
    [
      'another file',
      async () => Uint8Array.of(1, 2, 3),
      /^That file isn't a Glad You Asked backup/,
    ],
    [
      'a newer notebook',
      () => snapshot(phrase, SCHEMA_VERSION + 1),
      /from a newer version of the app/,
    ],
    ['a damaged one', damaged, /is damaged and can't be read/],
    [
      'one with a damaged header',
      async () => (await snapshot(phrase)).slice(0, 40),
      /is damaged and can't be read/,
    ],
    [
      'an encrypted one from before version 2',
      oldEncrypted,
      "That encrypted backup was made by an older test version and can't be opened any more. Nothing was changed.",
    ],
  ])('says what is wrong with %s, and changes nothing', async (_, file, text) => {
    const { choose } = await open(await file());
    await choose();
    expect(screen.getByText(text)).toBeOnTheScreen();
    expect(screen.getByText(/Nothing was changed\.$/)).toBeOnTheScreen();
    expect(haptic).toHaveBeenCalledWith('error');
    expect(mockRouter.navigate).not.toHaveBeenCalled();
    expect(restoreSnapshot).not.toHaveBeenCalled();
    // Gone with the next choice.
    jest.mocked(pickBackupFile).mockResolvedValue(null);
    await choose();
    expect(screen.queryByText(text)).toBeNull();
  });

  it.each([
    ['cannot be opened', new Error('gone'), "Couldn't open that file. Nothing was changed."],
    ['is far too big', new SnapshotError('NotASnapshot'), /^That file isn't a Glad You Asked/],
  ])('says so when the file %s', async (_, error, text) => {
    const { choose } = await open();
    jest.mocked(pickBackupFile).mockRejectedValue(error);
    await choose();
    expect(screen.getByText(text)).toBeOnTheScreen();
  });

  it('opens one picker on a double tap', async () => {
    await open();
    jest.mocked(pickBackupFile).mockReturnValue(new Promise(() => {}));
    await fireEvent.press(screen.getByTestId('restore-file'));
    await fireEvent.press(screen.getByTestId('restore-file'));
    expect(pickBackupFile).toHaveBeenCalledTimes(1);
  });
});

describe('The words', () => {
  const toWords = async () => {
    const view = await open(await snapshot(phrase));
    await view.choose();
    return view;
  };

  it('asks for them, counts them, and restores with the phrase', async () => {
    await toWords();
    expect(
      screen.getByText(
        'This backup, from today at 14:32, is encrypted. Type its 12 words in order.',
      ),
    ).toBeOnTheScreen();
    await fireEvent.changeText(phraseField(), phrase.split(' ').slice(0, 7).join(' '));
    expect(screen.getByText('7 of 12 words')).toBeOnTheScreen();
    expect(next()).toBeDisabled();
    // As someone might paste it.
    await fireEvent.changeText(phraseField(), ` ${phrase.toUpperCase().replaceAll(' ', '\n')} `);
    await fireEvent.press(next());
    expect(restoreSnapshot).toHaveBeenCalledWith(mockDb, localBackupTarget, {
      payload,
      phrase,
      place: null,
    });
    expect(mockShowSnackbar).toHaveBeenCalledWith('Notebook restored. Backups are on, encrypted.');
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/');
  });

  const words = phrase.split(' ');
  it.each([
    ['13 words', `${phrase} zoo`, "That's 13 words. A recovery phrase has 12."],
    [
      'a word that does not exist',
      [...words.slice(0, 3), 'lemno', ...words.slice(4)].join(' '),
      "Word 4, “lemno”, isn't one a recovery phrase can have. Check its spelling.",
    ],
    [
      'an impossible phrase',
      Array(12).fill('zoo').join(' '),
      "These words don't go together. Check their order and spelling.",
    ],
    ['the words of another one', phraseFrom(2), /^These words don't open this backup\./],
  ])('explains %s, keeps the text, and lets them try again', async (_, typed, text) => {
    await toWords();
    await fireEvent.changeText(phraseField(), typed);
    await fireEvent.press(next());
    expect(screen.getByText(text)).toBeOnTheScreen();
    expect(phraseField().props.value).toBe(typed);
    expect(screen.queryByText(/of 12 words$/)).toBeNull();
    expect(restoreSnapshot).not.toHaveBeenCalled();
    await fireEvent.changeText(phraseField(), phrase);
    expect(screen.queryByText(text)).toBeNull();
    await fireEvent.press(next());
    expect(restoreSnapshot).toHaveBeenCalledTimes(1);
  });

  it('takes Return as a space, where the cursor is', async () => {
    await toWords();
    // Lets the keyboard type it, rather than ending the field.
    expect(phraseField().props.submitBehavior).toBe('newline');
    await fireEvent.changeText(phraseField(), 'lemon\nzoo');
    expect(phraseField().props.value).toBe('lemon zoo');
    expect(screen.getByText('2 of 12 words')).toBeOnTheScreen();
  });

  it('goes back one step, or closes both', async () => {
    await toWords();
    await fireEvent.press(screen.getByTestId('modal-close'));
    expect(mockRouter.dismissTo).toHaveBeenLastCalledWith('/settings/backup');
    await fireEvent.press(screen.getByTestId('modal-back'));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });
});

describe('Replacing', () => {
  beforeEach(() => jest.mocked(isEmptyNotebook).mockResolvedValue(false));
  const body =
    "Your friends, notes and meetups will be replaced by the backup from today at 14:32. This can't be undone.";

  it('asks first, and Cancel changes nothing', async () => {
    jest.mocked(getBackupMode).mockResolvedValue('plain');
    const { choose } = await open(await snapshot(null));
    await choose();
    expect(jest.mocked(Alert.alert).mock.lastCall!.slice(0, 2)).toEqual([
      'Replace everything in this notebook?',
      body,
    ]);
    expect(restoreSnapshot).not.toHaveBeenCalled();
    await answer('Cancel');
    expect(restoreSnapshot).not.toHaveBeenCalled();
    await choose();
    await answer('Replace');
    expect(restoreSnapshot).toHaveBeenCalledTimes(1);
  });

  it.each([null, 'encrypted'] as const)(
    'says that backups will not be encrypted, when they were %s',
    async (mode) => {
      jest.mocked(getBackupMode).mockResolvedValue(mode);
      const { choose } = await open(await snapshot(null));
      await choose();
      expect(message()).toBe(`${body} New backups won't be encrypted.`);
    },
  );

  it.each([
    [1, 'Your draft will be deleted.'],
    [2, 'Your 2 drafts will be deleted.'],
  ])('says that Drafts go too (%i)', async (drafts, line) => {
    jest.mocked(countDrafts).mockResolvedValueOnce(drafts);
    const { choose } = await open(await snapshot(null));
    await choose();
    expect(message()).toBe(`${body} New backups won't be encrypted. ${line}`);
  });

  it.each([
    [false, `${body} The words you just typed will be your recovery phrase from now on.`],
    [true, body],
  ])('says when the typed phrase replaces the stored one (same: %s)', async (same, text) => {
    jest.mocked(isPhraseInUse).mockResolvedValue(same);
    const { choose, show } = await open(await snapshot(phrase));
    await choose();
    await fireEvent.changeText(phraseField(), phrase);
    await fireEvent.press(next());
    expect(message()).toBe(text);
    await answer('Cancel');
    await show();
    expect(screen.getByTestId('restore-screen')).toBeOnTheScreen();
    expect(restoreSnapshot).not.toHaveBeenCalled();
  });
});

describe('Restoring', () => {
  it('cannot be left, then closes everything and sets up the reminders', async () => {
    const listen = jest.spyOn(BackHandler, 'addEventListener');
    let finish = (_: boolean) => {};
    jest.mocked(restoreSnapshot).mockReturnValue(new Promise((done) => (finish = done)));
    const { choose } = await open(await snapshot(null));
    await choose();
    expect(mockSwipeBack).toHaveBeenLastCalledWith(false);
    expect(screen.getByTestId('restore-file')).toBeBusy();
    await fireEvent.press(screen.getByTestId('modal-close'));
    await act(async () => void (listen.mock.lastCall![1] as () => unknown)());
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
    expect(mockRouter.back).not.toHaveBeenCalled();
    await act(async () => finish(true));
    expect(mockRouter.dismissTo.mock.calls).toEqual([['/']]);
    expect(notebookRestored).toHaveBeenCalledWith(mockDb);
    expect(haptic).toHaveBeenCalledWith('success');
    expect(mockShowSnackbar.mock.calls).toEqual([
      ['Notebook restored. Backups are on, not encrypted.'],
    ]);
  });

  it('says when only the first backup failed', async () => {
    jest.mocked(restoreSnapshot).mockResolvedValue(false);
    const { choose } = await open(await snapshot(null));
    await choose();
    expect(mockShowSnackbar).toHaveBeenCalledWith(
      'Notebook restored, but backups are off. Turn them on in Settings.',
    );
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/');
  });

  it('goes back to choosing, with the reason, when it fails after the words', async () => {
    jest.mocked(restoreSnapshot).mockRejectedValue(new Error('disk'));
    const { choose, show } = await open(await snapshot(phrase));
    await choose();
    await fireEvent.changeText(phraseField(), phrase);
    await fireEvent.press(next());
    await show();
    expect(
      screen.getByText("Couldn't restore that backup. Nothing was changed."),
    ).toBeOnTheScreen();
    expect(notebookRestored).not.toHaveBeenCalled();
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
  });
});
