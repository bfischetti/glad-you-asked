import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';

import BackupScreen from '../../app/settings/backup';
import BackupModeScreen from '../../app/settings/backup/mode';
import {
  getRecoveryPhrase,
  hasRecoveryPhrase,
  onBackupsChanged,
  takeSnapshotToExport,
  turnOffBackups,
  turnOnEncryptedBackups,
  turnOnPlainBackups,
} from '@/backup/backups';
import { localBackupTarget } from '@/backup/localBackupTarget';
import { shareBackup } from '@/backup/shareBackup';
import {
  getBackupMode,
  getLastBackupMode,
  getLastSnapshotAt,
  getSnapshotFailedAt,
} from '@/db/settings';
import type { SqlDatabase } from '@/db/tx';
import { loadAppLock, phoneStateChanged, unlock } from '@/security/appLock';
import { authenticate, openPasscodeSettings } from '@/security/authenticate';
import { getPhraseToShow, setPhraseToShow } from '@/settings/phraseToShow';
import { haptic } from '@/ui/haptics';

const mockNavigation = { isFocused: jest.fn() };
const mockRouter = { push: jest.fn(), navigate: jest.fn(), dismissTo: jest.fn() };
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    Stack: { Screen: () => null },
    useRouter: () => mockRouter,
    useNavigation: () => mockNavigation,
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
  };
});
const mockDb = {};
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual<object>('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/i18n/device', () => ({
  deviceFormatContext: () => ({ locale: 'en-GB', uses24hourClock: true }),
}));
const mockShowSnackbar = jest.fn();
jest.mock('@/ui/SnackbarHost', () => ({ useSnackbar: () => mockShowSnackbar }));
jest.mock('@/ui/haptics', () => ({ haptic: jest.fn() }));
jest.mock('@/db/settings', () => ({
  getAppLock: jest.fn(async () => true),
  getBackupMode: jest.fn(),
  getLastBackupMode: jest.fn(),
  getLastSnapshotAt: jest.fn(),
  getSnapshotFailedAt: jest.fn(),
}));
jest.mock('@/backup/backups', () => ({
  getRecoveryPhrase: jest.fn(),
  hasRecoveryPhrase: jest.fn(),
  takeSnapshotToExport: jest.fn(),
  turnOffBackups: jest.fn(),
  turnOnEncryptedBackups: jest.fn(),
  turnOnPlainBackups: jest.fn(),
  onBackupsChanged: jest.fn(),
}));
jest.mock('@/backup/shareBackup', () => ({ shareBackup: jest.fn() }));
jest.mock('@/security/authenticate', () => ({
  authenticate: jest.fn(),
  openPasscodeSettings: jest.fn(),
}));
jest.mock('@/backup/localBackupTarget', () => ({ localBackupTarget: { listBackups: jest.fn() } }));

const madeAt = new Date();
madeAt.setHours(14, 32, 0, 0);

function stored(mode: 'plain' | 'encrypted' | null, count: number) {
  jest.mocked(getBackupMode).mockResolvedValue(mode);
  jest.mocked(getLastSnapshotAt).mockResolvedValue(count > 0 ? madeAt : null);
  jest
    .mocked(localBackupTarget.listBackups)
    .mockResolvedValue(
      Array.from({ length: count }, (_, i) => ({ name: `${i}`, createdAt: madeAt })),
    );
}

/** Presses a button of the open dialog. */
const answer = (text: string) => {
  const buttons = jest.mocked(Alert.alert).mock.lastCall![2]!;
  return act(async () => buttons.find((button) => button.text === text)!.onPress!());
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest.mocked(onBackupsChanged).mockReturnValue(() => {});
  jest.mocked(turnOnPlainBackups).mockResolvedValue();
  jest.mocked(turnOnEncryptedBackups).mockResolvedValue();
  jest.mocked(getRecoveryPhrase).mockResolvedValue(null);
  jest.mocked(hasRecoveryPhrase).mockResolvedValue(false);
  jest.mocked(turnOffBackups).mockResolvedValue();
  jest.mocked(getLastBackupMode).mockResolvedValue(null);
  jest.mocked(authenticate).mockResolvedValue('allowed');
  setPhraseToShow(null);
  mockNavigation.isFocused.mockReturnValue(true);
  jest.mocked(takeSnapshotToExport).mockResolvedValue('new.gyasnap');
  jest.mocked(shareBackup).mockResolvedValue();
  jest.mocked(getSnapshotFailedAt).mockResolvedValue(null);
  stored(null, 0);
});

describe('Settings → Backup', () => {
  const toggle = () => screen.findByRole('switch', { name: 'Back up this notebook' });

  it('is off at first, says what that means, and leads to the modes', async () => {
    await render(<BackupScreen />);
    expect(await toggle()).not.toBeChecked();
    expect(screen.getByText(/^Your notes are only on this phone\./)).toBeOnTheScreen();
    expect(screen.queryByText('Mode')).toBeNull();
    expect(screen.queryByText('Last backup')).toBeNull();
    await fireEvent.press(await toggle());
    expect(mockRouter.navigate).toHaveBeenCalledWith('/settings/backup/mode');
    expect(await toggle()).not.toBeChecked();
  });

  it('shows the mode, the last backup and how many are kept', async () => {
    stored('plain', 3);
    await render(<BackupScreen />);
    expect(await toggle()).toBeChecked();
    for (const row of ['Mode, Not encrypted', 'Last backup, Today at 14:32', 'Backups kept, 3']) {
      expect(screen.getByLabelText(row)).toBeOnTheScreen();
    }
    expect(screen.getByText(/^The last 10 are kept, on this phone only\./)).toBeOnTheScreen();
    expect(screen.queryByText(/^Your notes are only/)).toBeNull();
    expect(screen.getByText(/^A backup is made after you write a note/)).toBeOnTheScreen();
    expect(screen.queryByText(/failed/)).toBeNull();
    await fireEvent.press(screen.getByTestId('backup-mode'));
    expect(mockRouter.navigate).toHaveBeenCalledWith('/settings/backup/mode');
  });

  it('says when the last one failed, and still shows the last good one', async () => {
    stored('plain', 3);
    const failedAt = new Date(madeAt);
    failedAt.setHours(16, 5);
    jest.mocked(getSnapshotFailedAt).mockResolvedValue(failedAt);
    await render(<BackupScreen />);
    expect(
      await screen.findByText(
        "Last backup failed, today at 16:05. It'll try again after your next note.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText('Try again')).toBeNull();
    expect(screen.getByLabelText('Last backup, Today at 14:32')).toBeOnTheScreen();
  });

  it('says nothing of an old failure while backups are off', async () => {
    jest.mocked(getSnapshotFailedAt).mockResolvedValue(madeAt);
    await render(<BackupScreen />);
    expect(await toggle()).not.toBeChecked();
    expect(screen.queryByText(/failed/)).toBeNull();
  });

  it('shows no switch until it knows whether backups are on', async () => {
    jest.mocked(getBackupMode).mockReturnValue(new Promise(() => {}));
    await render(<BackupScreen />);
    const row = screen.getByTestId('backup-switch');
    expect(row).toBeDisabled();
    expect(row.queryAll((node) => node.type === 'RCTSwitch')).toHaveLength(0);
  });

  it('leaves out the backups when they could not be read; the rest works', async () => {
    stored('plain', 3);
    jest.mocked(localBackupTarget.listBackups).mockRejectedValue(new Error('disk'));
    await render(<BackupScreen />);
    expect(await toggle()).toBeChecked();
    expect(screen.queryByText('Backups kept')).toBeNull();
  });

  it('can try again when it could not tell whether backups are on', async () => {
    jest.mocked(getBackupMode).mockRejectedValueOnce(new Error('disk'));
    await render(<BackupScreen />);
    await fireEvent.press(await screen.findByText('Try again'));
    expect(await toggle()).not.toBeChecked();
  });

  it('follows a change made while it is open', async () => {
    await render(<BackupScreen />);
    expect(await toggle()).not.toBeChecked();
    stored('plain', 1);
    const listeners = jest.mocked(onBackupsChanged).mock.calls.map(([listener]) => listener);
    await act(async () => listeners.forEach((listener) => listener()));
    expect(await toggle()).toBeChecked();
    expect(screen.getByLabelText('Backups kept, 1')).toBeOnTheScreen();
  });
});

describe('Turning backups off', () => {
  const toggle = () => screen.findByRole('switch', { name: 'Back up this notebook' });

  it('does it at once, and says that the backups are kept', async () => {
    stored('plain', 3);
    await render(<BackupScreen />);
    await fireEvent.press(await toggle());
    expect(turnOffBackups).toHaveBeenCalledWith(mockDb, localBackupTarget);
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(mockRouter.navigate).not.toHaveBeenCalled();
    expect(mockShowSnackbar).toHaveBeenCalledWith('Backups are off. The ones you have are kept.');
  });

  it('says so when it fails', async () => {
    stored('plain', 3);
    jest.mocked(turnOffBackups).mockRejectedValue(new Error('disk'));
    await render(<BackupScreen />);
    await fireEvent.press(await toggle());
    expect(mockShowSnackbar.mock.calls).toEqual([["Couldn't save the setting. Try again."]]);
  });

  it('still shows the backups while off, and that the phrase is kept', async () => {
    stored(null, 3);
    jest.mocked(hasRecoveryPhrase).mockResolvedValue(true);
    await render(<BackupScreen />);
    expect(await toggle()).not.toBeChecked();
    expect(screen.getByText(/^Your recovery phrase is kept/)).toBeOnTheScreen();
    expect(screen.getByLabelText('Backups kept, 3')).toBeOnTheScreen();
    for (const id of ['backup-mode', 'backup-view-phrase', 'backup-reset-phrase']) {
      expect(screen.queryByTestId(id)).toBeNull();
    }
  });
});

describe('Recovery phrase rows', () => {
  const open = async (mode: 'plain' | 'encrypted' = 'encrypted', hasPhrase = true) => {
    stored(mode, 1);
    jest.mocked(hasRecoveryPhrase).mockResolvedValue(hasPhrase);
    jest.mocked(getRecoveryPhrase).mockResolvedValue('lemon orbit');
    await render(<BackupScreen />);
    await screen.findByTestId('backup-mode');
  };
  const view = () => screen.queryByTestId('backup-view-phrase');
  const reset = () => screen.queryByTestId('backup-reset-phrase');

  it('can view and reset it in Encrypted, only view it after leaving Encrypted', async () => {
    await open('encrypted');
    expect(view()).toHaveAccessibleName('View recovery phrase');
    expect(reset()).toHaveAccessibleName('Reset recovery phrase');
    await screen.unmount();
    await open('plain');
    expect(view()).toBeOnTheScreen();
    expect(reset()).toBeNull();
    await screen.unmount();
    await open('plain', false);
    expect(view()).toBeNull();
  });

  it('can still be reset when it cannot be read any more', async () => {
    await open('encrypted', false);
    expect(view()).toBeNull();
    expect(reset()).toBeOnTheScreen();
  });

  it('shows it after the passcode, handed over outside the route', async () => {
    await open();
    await fireEvent.press(view()!);
    expect(authenticate).toHaveBeenCalledWith('See your recovery phrase');
    expect(mockRouter.navigate.mock.calls).toEqual([['/settings/backup/phrase']]);
    expect(getPhraseToShow()).toBe('lemon orbit');
  });

  it('stays, without a word, when the passcode was refused', async () => {
    jest.mocked(authenticate).mockResolvedValue('refused');
    await open();
    await fireEvent.press(view()!);
    expect(getRecoveryPhrase).not.toHaveBeenCalled();
    expect(mockRouter.navigate).not.toHaveBeenCalled();
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(getPhraseToShow()).toBeNull();
  });

  it('asks once on a double tap', async () => {
    jest.mocked(authenticate).mockReturnValue(new Promise(() => {}));
    await open();
    await fireEvent.press(view()!);
    await fireEvent.press(view()!);
    expect(authenticate).toHaveBeenCalledTimes(1);
  });

  it('asks for a passcode on a phone that has none', async () => {
    jest.mocked(authenticate).mockResolvedValue('noPasscode');
    await open();
    await fireEvent.press(view()!);
    expect(jest.mocked(Alert.alert).mock.lastCall!.slice(0, 2)).toEqual([
      'Set a passcode first',
      'To see your recovery phrase, this phone needs a passcode, so that nobody else can see it.',
    ]);
    await answer('Open phone settings');
    expect(openPasscodeSettings).toHaveBeenCalledTimes(1);
    expect(mockRouter.navigate).not.toHaveBeenCalled();
  });

  it('warns about older backups before a reset', async () => {
    await open();
    await fireEvent.press(reset()!);
    expect(jest.mocked(Alert.alert).mock.lastCall!.slice(0, 2)).toEqual([
      'Reset your recovery phrase?',
      "Encrypted backups made until now can only be read with the old words. Without them, they can't be read at all.",
    ]);
    await answer('Cancel');
    expect(mockRouter.navigate).not.toHaveBeenCalled();
    await fireEvent.press(reset()!);
    await answer('Reset');
    expect(mockRouter.navigate).toHaveBeenCalledWith('/recovery-phrase/new');
  });
});

it.each([null, 'plain', 'encrypted'] as const)(
  'offers to restore a backup while backups are %s',
  async (mode) => {
    stored(mode, 0);
    await render(<BackupScreen />);
    await fireEvent.press(await screen.findByTestId('backup-restore'));
    expect(mockRouter.navigate).toHaveBeenCalledWith('/restore');
  },
);

describe('Export backup', () => {
  const row = () => screen.getByTestId('backup-export');
  const open = async (mode: 'plain' | 'encrypted') => {
    stored(mode, 1);
    await render(<BackupScreen />);
    await screen.findByTestId('backup-export');
  };

  it('is offered only while backups are on, and warns when they are not encrypted', async () => {
    const warning = "An exported backup isn't encrypted. Anyone who gets it can read your notes.";
    const advice = /Export one to keep a copy somewhere else\.$/;
    await open('plain');
    expect(screen.getByText(warning)).toBeOnTheScreen();
    expect(screen.getByText(advice)).toBeOnTheScreen();
    await screen.unmount();
    await open('encrypted');
    expect(screen.queryByText(warning)).toBeNull();
    await screen.unmount();
    stored(null, 1);
    await render(<BackupScreen />);
    await screen.findByText('Backups kept');
    expect(screen.queryByTestId('backup-export')).toBeNull();
    expect(screen.queryByText(advice)).toBeNull();
  });

  it('makes a fresh backup, then shares that one, without a message', async () => {
    let finish = (_: string) => {};
    jest.mocked(takeSnapshotToExport).mockReturnValue(new Promise((done) => (finish = done)));
    await open('encrypted');
    await fireEvent.press(row());
    expect(row()).toHaveAccessibleName('Export backup, Preparing…');
    expect(row()).toBeDisabled();
    await fireEvent.press(row());
    expect(takeSnapshotToExport).toHaveBeenCalledTimes(1);
    expect(shareBackup).not.toHaveBeenCalled();
    await act(async () => finish('new.gyasnap'));
    expect(jest.mocked(shareBackup).mock.calls).toEqual([['new.gyasnap']]);
    expect(row()).toHaveAccessibleName('Export backup');
    expect(mockShowSnackbar).not.toHaveBeenCalled();
  });

  it('works again even if the share sheet never reports back', async () => {
    jest.mocked(shareBackup).mockReturnValue(new Promise(() => {}));
    await open('plain');
    await fireEvent.press(row());
    await fireEvent.press(row());
    expect(shareBackup).toHaveBeenCalledTimes(2);
  });

  it('says so when the backup could not be made', async () => {
    jest.mocked(takeSnapshotToExport).mockRejectedValue(new Error('full'));
    await open('plain');
    await fireEvent.press(row());
    expect(mockShowSnackbar.mock.calls).toEqual([["Couldn't make a backup. Try again."]]);
    expect(shareBackup).not.toHaveBeenCalled();
    expect(row()).toBeEnabled();
  });

  it.each([
    ['locked', 'active'],
    ['away and not locked yet', 'background'],
  ])('opens the share sheet only after unlocking, when the app is %s', async (_, phone) => {
    let finish = (_name: string) => {};
    jest.mocked(takeSnapshotToExport).mockReturnValue(new Promise((done) => (finish = done)));
    await loadAppLock({ getFirstAsync: async () => ({ value: 'on' }) } as unknown as SqlDatabase);
    unlock();
    await open('plain');
    await fireEvent.press(row());
    await act(async () => phoneStateChanged(phone, phone === 'active'));
    await act(async () => finish('new.gyasnap'));
    expect(row()).toHaveAccessibleName('Export backup');
    expect(shareBackup).not.toHaveBeenCalled();
    await act(async () => phoneStateChanged('active', true));
    expect(shareBackup).not.toHaveBeenCalled();
    await act(async () => unlock());
    expect(jest.mocked(shareBackup).mock.calls).toEqual([['new.gyasnap']]);
  });

  it('opens no share sheet over another screen', async () => {
    mockNavigation.isFocused.mockReturnValue(false);
    await open('plain');
    await fireEvent.press(row());
    expect(takeSnapshotToExport).toHaveBeenCalledTimes(1);
    expect(shareBackup).not.toHaveBeenCalled();
  });
});

describe('Backup mode', () => {
  const next = () => screen.getByTestId('mode-continue');
  const choosePlain = async () => {
    await fireEvent.press(screen.getByTestId('mode-plain'));
    await fireEvent.press(next());
  };

  it('suggests Encrypted, and only acts on Continue', async () => {
    await render(<BackupModeScreen />);
    expect(screen.getByTestId('mode-encrypted')).toBeChecked();
    await fireEvent.press(screen.getByTestId('mode-plain'));
    expect(screen.getByTestId('mode-plain')).toBeChecked();
    expect(screen.getByTestId('mode-encrypted')).not.toBeChecked();
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(mockRouter.navigate).not.toHaveBeenCalled();
  });

  it('leads from Encrypted to a new Recovery phrase, without turning on yet', async () => {
    await render(<BackupModeScreen />);
    await fireEvent.press(next());
    expect(mockRouter.navigate).toHaveBeenCalledWith('/recovery-phrase/new');
    expect(turnOnEncryptedBackups).not.toHaveBeenCalled();
    expect(mockShowSnackbar).not.toHaveBeenCalled();
  });

  it('uses the Recovery phrase that is already stored', async () => {
    jest.mocked(getRecoveryPhrase).mockResolvedValue('lemon orbit');
    await render(<BackupModeScreen />);
    await fireEvent.press(next());
    expect(turnOnEncryptedBackups).toHaveBeenCalledWith(mockDb, localBackupTarget);
    expect(mockRouter.navigate).not.toHaveBeenCalled();
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/settings/backup');
    expect(mockRouter.dismissTo).toHaveBeenCalledTimes(1);
  });

  it('warns who can read them, then turns on and goes back', async () => {
    await render(<BackupModeScreen />);
    await choosePlain();
    expect(jest.mocked(Alert.alert).mock.lastCall!.slice(0, 2)).toEqual([
      'Turn on backups without encryption?',
      'Anyone with access to your iCloud/Google account can read these notes.',
    ]);
    expect(turnOnPlainBackups).not.toHaveBeenCalled();
    await answer('Turn on');
    expect(turnOnPlainBackups).toHaveBeenCalledWith(mockDb, localBackupTarget);
    expect(mockShowSnackbar).toHaveBeenCalledWith('Backups are on');
    expect(haptic).toHaveBeenCalledWith('success');
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/settings/backup');
    expect(mockRouter.dismissTo).toHaveBeenCalledTimes(1);
  });

  it('stays, with nothing changed, on Cancel, and can be asked again', async () => {
    await render(<BackupModeScreen />);
    await choosePlain();
    await answer('Cancel');
    expect(turnOnPlainBackups).not.toHaveBeenCalled();
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
    await fireEvent.press(next());
    expect(Alert.alert).toHaveBeenCalledTimes(2);
  });

  it('ignores taps while the first backup is made, and leaves alone a screen already left', async () => {
    let finish = () => {};
    jest.mocked(turnOnPlainBackups).mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const { unmount } = await render(<BackupModeScreen />);
    await choosePlain();
    await answer('Turn on');
    expect(next()).toBeDisabled();
    expect(next()).toBeBusy();
    await fireEvent.press(next());
    expect(Alert.alert).toHaveBeenCalledTimes(1);
    await unmount();
    await act(async () => finish());
    expect(mockShowSnackbar).toHaveBeenCalledWith('Backups are on');
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
  });

  it('stays and says so when the first backup fails, and tries again without the warning', async () => {
    jest.mocked(turnOnPlainBackups).mockRejectedValueOnce(new Error('full'));
    await render(<BackupModeScreen />);
    await choosePlain();
    await answer('Turn on');
    expect(screen.getByText("Couldn't make a backup. Try again.")).toBeOnTheScreen();
    expect(haptic).toHaveBeenCalledWith('error');
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(Alert.alert).toHaveBeenCalledTimes(1);
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/settings/backup');
    expect(mockRouter.dismissTo).toHaveBeenCalledTimes(1);
  });

  it('tries again once on a double tap', async () => {
    jest.mocked(turnOnPlainBackups).mockRejectedValueOnce(new Error('full'));
    await render(<BackupModeScreen />);
    await choosePlain();
    await answer('Turn on');
    const retry = screen.getByRole('button', { name: 'Try again' });
    // Both before the screen can update.
    await act(async () => {
      void fireEvent.press(retry);
      void fireEvent.press(retry);
    });
    expect(turnOnPlainBackups).toHaveBeenCalledTimes(2);
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/settings/backup');
    expect(mockRouter.dismissTo).toHaveBeenCalledTimes(1);
  });

  it('suggests the mode used before backups were turned off', async () => {
    jest.mocked(getLastBackupMode).mockResolvedValue('plain');
    await render(<BackupModeScreen />);
    expect(screen.getByTestId('mode-plain')).toBeChecked();
    expect(next()).toBeEnabled();
    expect(screen.queryByText(/^Backups you already have/)).toBeNull();
  });

  it('switches to Not encrypted after its own warning', async () => {
    stored('encrypted', 1);
    await render(<BackupModeScreen />);
    expect(screen.getByTestId('mode-encrypted')).toBeChecked();
    expect(next()).toBeDisabled();
    expect(screen.getByText('Backups you already have stay as they are.')).toBeOnTheScreen();
    await choosePlain();
    expect(jest.mocked(Alert.alert).mock.lastCall![0]).toBe('Switch to not encrypted?');
    await answer('Switch');
    expect(mockShowSnackbar).toHaveBeenCalledWith("New backups won't be encrypted");
  });

  it('switches to Encrypted with the stored phrase, without a dialog', async () => {
    stored('plain', 1);
    jest.mocked(getRecoveryPhrase).mockResolvedValue('lemon orbit');
    await render(<BackupModeScreen />);
    expect(next()).toBeDisabled();
    await fireEvent.press(screen.getByTestId('mode-encrypted'));
    await fireEvent.press(next());
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(turnOnEncryptedBackups).toHaveBeenCalledTimes(1);
    expect(mockShowSnackbar).toHaveBeenCalledWith('New backups will be encrypted');
  });

  it('says what "Try again" did, even if the other mode is chosen by then', async () => {
    stored('encrypted', 1);
    jest.mocked(turnOnPlainBackups).mockRejectedValueOnce(new Error('full'));
    await render(<BackupModeScreen />);
    await choosePlain();
    await answer('Switch');
    await fireEvent.press(screen.getByTestId('mode-encrypted'));
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(turnOnPlainBackups).toHaveBeenCalledTimes(2);
    expect(mockShowSnackbar.mock.calls).toEqual([["New backups won't be encrypted"]]);
  });

  it('can try again when it could not tell the mode', async () => {
    jest.mocked(getBackupMode).mockRejectedValueOnce(new Error('disk'));
    await render(<BackupModeScreen />);
    expect(next()).toBeDisabled();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByTestId('mode-encrypted')).toBeChecked();
    expect(next()).toBeEnabled();
  });
});
