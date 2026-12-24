import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';

import BackupScreen from '../../app/settings/backup';
import BackupModeScreen from '../../app/settings/backup/mode';
import {
  getRecoveryPhrase,
  onBackupsChanged,
  turnOnEncryptedBackups,
  turnOnPlainBackups,
} from '@/backup/backups';
import { localBackupTarget } from '@/backup/localBackupTarget';
import { getBackupMode, getLastSnapshotAt, getSnapshotFailedAt } from '@/db/settings';
import { haptic } from '@/ui/haptics';

const mockRouter = { push: jest.fn(), navigate: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    Stack: { Screen: () => null },
    useRouter: () => mockRouter,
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
  getBackupMode: jest.fn(),
  getLastSnapshotAt: jest.fn(),
  getSnapshotFailedAt: jest.fn(),
}));
jest.mock('@/backup/backups', () => ({
  getRecoveryPhrase: jest.fn(),
  turnOnEncryptedBackups: jest.fn(),
  turnOnPlainBackups: jest.fn(),
  onBackupsChanged: jest.fn(),
}));
jest.mock('@/backup/localBackupTarget', () => ({ localBackupTarget: { listBackups: jest.fn() } }));

const madeAt = new Date();
madeAt.setHours(14, 32, 0, 0);

function stored(mode: 'plain' | null, count: number) {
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
    expect(mockRouter.push).toHaveBeenCalledWith('/settings/backup/mode');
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
    await fireEvent.press(await toggle());
    expect(mockRouter.push).not.toHaveBeenCalled();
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
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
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
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('stays, with nothing changed, on Cancel, and can be asked again', async () => {
    await render(<BackupModeScreen />);
    await choosePlain();
    await answer('Cancel');
    expect(turnOnPlainBackups).not.toHaveBeenCalled();
    expect(mockRouter.back).not.toHaveBeenCalled();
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
    expect(mockRouter.back).not.toHaveBeenCalled();
  });

  it('stays and says so when the first backup fails, and tries again without the warning', async () => {
    jest.mocked(turnOnPlainBackups).mockRejectedValueOnce(new Error('full'));
    await render(<BackupModeScreen />);
    await choosePlain();
    await answer('Turn on');
    expect(screen.getByText("Couldn't make a backup. Try again.")).toBeOnTheScreen();
    expect(haptic).toHaveBeenCalledWith('error');
    expect(mockRouter.back).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(Alert.alert).toHaveBeenCalledTimes(1);
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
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
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });
});
