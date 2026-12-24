import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert, AppState, BackHandler } from 'react-native';

import RestoreLayout from '../../app/restore/_layout';
import ChooseBackupScreen from '../../app/restore/index';
import SettingsScreen from '../../app/settings';
import BackupScreen from '../../app/settings/backup';
import BackupModeScreen from '../../app/settings/backup/mode';
import BackupPlaceScreen from '../../app/settings/backup/place';
import { saveToCloudToo, startWithNewPhrase, turnOnPlainBackups } from '@/backup/backups';
import { offeredCloud, type Cloud } from '@/backup/cloud';
import { copyToCloud } from '@/backup/cloudCopy';
import { CloudError, type CloudProblem } from '@/backup/cloudError';
import { localBackupTarget } from '@/backup/localBackupTarget';
import { connectCloud } from '@/backup/place';
import type { BackupTarget } from '@/backup/target';
import { initDatabase } from '@/db';
import { getBackupPlace, getCloudAccount, setBackupPlace, setCloudProblem } from '@/db/cloudBackup';
import { addFriend, listFriends } from '@/db/friends';
import { getBackupMode } from '@/db/settings';
import { openTestDatabase } from '@/db/testing/node-sqlite';
import type { SqlDatabase } from '@/db/tx';
import { generateRecoveryPhrase } from '@/domain/recoveryPhrase';
import { phoneStateChanged, setAppLock, unlock } from '@/security/appLock';
import { cloudFileName, snapshotTimeFromName } from '@/domain/snapshotSchedule';

const mockRouter = {
  navigate: jest.fn(),
  back: jest.fn(),
  dismissTo: jest.fn(),
};
const mockSteps = { index: () => <ChooseBackupScreen /> };
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    Stack: Object.assign(() => mockSteps.index(), { Screen: () => null }),
    useRouter: () => mockRouter,
    useNavigation: () => ({ isFocused: () => true }),
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
  };
});
let mockDb: SqlDatabase;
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
jest.mock('@/firstLaunch', () => ({
  finishFirstLaunch: jest.fn(async () => {}),
  useIsFirstLaunch: () => false,
}));
jest.mock('@/notifications/reminders', () => ({ notebookRestored: jest.fn(async () => {}) }));
jest.mock('@/notifications/useReminderPermission', () => ({ useReminderPermission: () => 'on' }));
jest.mock('@/backup/pickBackupFile', () => ({ pickBackupFile: jest.fn() }));
jest.mock('@/backup/shareBackup', () => ({ shareBackup: jest.fn() }));
jest.mock('@/backup/cloud', () => ({ offeredCloud: jest.fn() }));
const mockPhone = new Map<string, Uint8Array>();
jest.mock('@/backup/localBackupTarget', () => ({
  localBackupTarget: {
    upload: async (name: string, file: Uint8Array) => void mockPhone.set(name, file),
    listBackups: async () => mockList(mockPhone),
    download: async (name: string) => mockPhone.get(name)!,
    delete: async (name: string) => void mockPhone.delete(name),
  },
}));
const mockSecrets = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (name: string) => mockSecrets.get(name) ?? null,
  setItemAsync: async (name: string, value: string) => void mockSecrets.set(name, value),
  deleteItemAsync: async (name: string) => void mockSecrets.delete(name),
}));
jest.mock('expo-crypto', () => ({
  getRandomBytes: (length: number) =>
    new Uint8Array(jest.requireActual('node:crypto').randomBytes(length)),
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

const mockList = (files: Map<string, Uint8Array>) =>
  [...files.keys()].map((name) => ({ name, createdAt: snapshotTimeFromName(name)! }));

const drive = new Map<string, Uint8Array>();
let problem: CloudProblem | null;
const answers = async <T,>(value: T) => {
  if (problem) throw new CloudError(problem, 'x');
  return value;
};
const driveTarget: BackupTarget = {
  upload: async (name, file) => void (await answers(drive.set(name, file))),
  listBackups: () => answers(mockList(drive)),
  download: (name) => answers(drive.get(name)!),
  delete: async (name) => void drive.delete(name),
};
const connect = jest.fn<ReturnType<Cloud['connect']>, []>();
const disconnect = jest.fn(async () => {});
const isUsable = jest.fn(async () => true);
const phrase = generateRecoveryPhrase((length) => new Uint8Array(length).fill(1));

const settled = () => act(() => copyToCloud(mockDb, localBackupTarget));
const press = async (id: string) => fireEvent.press(await screen.findByTestId(id));
/** Presses a button of the open dialog. */
const answer = async (text: string) => {
  await waitFor(() => expect(Alert.alert).toHaveBeenCalled());
  const buttons = jest.mocked(Alert.alert).mock.lastCall![2]!;
  jest.mocked(Alert.alert).mockClear();
  await act(async () => buttons.find((button) => button.text === text)!.onPress!());
};
const dialog = () => jest.mocked(Alert.alert).mock.lastCall!.slice(0, 2);

async function saving(mode: 'plain' | 'encrypted') {
  if (mode === 'plain') await turnOnPlainBackups(mockDb, localBackupTarget);
  else await startWithNewPhrase(mockDb, localBackupTarget, phrase);
  await connectCloud(mockDb);
  await saveToCloudToo(mockDb, localBackupTarget);
  await copyToCloud(mockDb, localBackupTarget);
}

beforeEach(async () => {
  jest.clearAllMocks();
  [mockPhone, mockSecrets, drive].forEach((files) => files.clear());
  problem = null;
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest.spyOn(BackHandler, 'addEventListener').mockReturnValue({ remove: () => {} });
  connect.mockResolvedValue({ result: 'connected', email: 'ana@example.com' });
  isUsable.mockResolvedValue(true);
  jest.mocked(offeredCloud).mockReturnValue({
    place: 'google',
    target: driveTarget,
    sendsLater: false,
    isUsable,
    connect,
    disconnect,
  });
  mockDb = openTestDatabase().db;
  await initDatabase(mockDb);
});
// Copies still going on would reach into the next test.
afterEach(settled);

describe('in a build without a cloud', () => {
  it('nothing mentions one, even if it was chosen before', async () => {
    await saving('plain');
    jest.mocked(offeredCloud).mockReturnValue(null);
    await render(<BackupScreen />);
    expect(await screen.findByLabelText('Mode, Not encrypted')).toBeOnTheScreen();
    expect(screen.queryByText(/Google|Save to|iCloud/)).toBeNull();
    expect(screen.getByText(/^The last 10 are kept, on this phone only\./)).toBeOnTheScreen();
  });
});

describe('Turning backups on', () => {
  it('asks where first, and after that goes straight to the mode', async () => {
    const view = await render(<BackupScreen />);
    await screen.findByText(/^Your notes are only on this phone\./);
    await press('backup-switch');
    expect(mockRouter.navigate).toHaveBeenLastCalledWith('/settings/backup/place');
    await view.unmount();
    await setBackupPlace(mockDb, 'phone');
    await render(<BackupScreen />);
    await screen.findByText(/^Your notes are only on this phone\./);
    await press('backup-switch');
    expect(mockRouter.navigate).toHaveBeenLastCalledWith('/settings/backup/mode');
  });

  it('recommends Google Drive, signs in only on Continue, then asks for the mode', async () => {
    await render(<BackupPlaceScreen />);
    expect(await screen.findByTestId('place-cloud')).toBeChecked();
    expect(screen.getByText('Google Drive (recommended)')).toBeOnTheScreen();
    expect(connect).not.toHaveBeenCalled();
    await press('place-continue');
    await waitFor(() => expect(mockRouter.navigate).toHaveBeenCalledWith('/settings/backup/mode'));
    expect(await getBackupPlace(mockDb)).toBe('cloud');
    // Not on yet.
    expect(await getBackupMode(mockDb)).toBeNull();
    expect(mockPhone.size).toBe(0);
  });

  it.each([
    [{ result: 'cancelled' }, null],
    [{ result: 'notAllowed' }, /needs your permission to keep backups in Google Drive/],
    [new CloudError('offline', 'x'), /^You're offline\./],
    [new CloudError('failed', 'x'), /^Couldn't connect to Google Drive\./],
  ] as const)('stays when signing in gives %j', async (outcome, message) => {
    if (outcome instanceof Error) connect.mockRejectedValue(outcome);
    else connect.mockResolvedValue(outcome);
    await render(<BackupPlaceScreen />);
    await screen.findByTestId('place-cloud');
    await press('place-continue');
    if (message) expect(await screen.findByText(message)).toBeOnTheScreen();
    await waitFor(() => expect(screen.getByTestId('place-continue')).toBeEnabled());
    if (!message) expect(screen.queryByRole('alert')).toBeNull();
    expect(mockRouter.navigate).not.toHaveBeenCalled();
    expect(await getBackupPlace(mockDb)).toBeNull();
  });

  it('offers this phone only where Google services are missing', async () => {
    isUsable.mockResolvedValue(false);
    await render(<BackupPlaceScreen />);
    expect(await screen.findByTestId('place-phone')).toBeChecked();
    expect(screen.getByTestId('place-cloud')).toBeDisabled();
    expect(
      screen.getByText("This phone doesn't have the Google services it needs."),
    ).toBeOnTheScreen();
    await press('place-continue');
    await waitFor(() => expect(mockRouter.navigate).toHaveBeenCalled());
    expect(await getBackupPlace(mockDb)).toBe('phone');
    expect(mockShowSnackbar).not.toHaveBeenCalled();
  });

  it.each([
    ['cloud', 'Anyone with access to your Google account can read these notes.'],
    ['phone', 'Anyone who gets one of these backups can read your notes.'],
  ] as const)('with the place %s, warns who can read them', async (place, body) => {
    await setBackupPlace(mockDb, place);
    await render(<BackupModeScreen />);
    await press('mode-plain');
    await press('mode-continue');
    await waitFor(() => expect(Alert.alert).toHaveBeenCalled());
    expect(dialog()).toEqual(['Turn on backups without encryption?', body]);
    await answer('Cancel');
  });
});

describe('Save to, with backups on', () => {
  it('asks before Not encrypted ones go to Google Drive', async () => {
    await turnOnPlainBackups(mockDb, localBackupTarget);
    await render(<BackupPlaceScreen />);
    expect(await screen.findByTestId('place-phone')).toBeChecked();
    expect(screen.getByTestId('place-continue')).toBeDisabled();
    await press('place-cloud');
    await press('place-continue');
    await waitFor(() => expect(Alert.alert).toHaveBeenCalled());
    expect(dialog()).toEqual([
      'Save to Google Drive without encryption?',
      'Anyone with access to your Google account can read these notes.',
    ]);
    await answer('Cancel');
    expect(connect).not.toHaveBeenCalled();
    await press('place-continue');
    await answer('Save there');
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalledTimes(1));
    expect(mockShowSnackbar).toHaveBeenCalledWith('New backups will be saved to Google Drive too');
    await settled();
    expect(drive.size).toBe(1);
  });

  it('does not ask for encrypted ones', async () => {
    await startWithNewPhrase(mockDb, localBackupTarget, phrase);
    await render(<BackupPlaceScreen />);
    await press('place-cloud');
    await press('place-continue');
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalledTimes(1));
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('goes back to this phone only at once', async () => {
    await saving('plain');
    await render(<BackupPlaceScreen />);
    await press('place-phone');
    await press('place-continue');
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalledTimes(1));
    expect(mockShowSnackbar).toHaveBeenCalledWith(
      'New backups are saved on this phone only. The ones in Google Drive are kept.',
    );
    expect(disconnect).toHaveBeenCalledTimes(1);
  });
});

const NOTHING_YET = /^Nothing is in Google Drive yet\./;

describe('Settings → Backup, saving to Google Drive', () => {
  it('says what has arrived, and for whom', async () => {
    await saving('encrypted');
    await render(<BackupScreen />);
    expect(await screen.findByLabelText('Save to, Google Drive')).toBeOnTheScreen();
    expect(await screen.findByLabelText(/^In Google Drive, Today at/)).toBeOnTheScreen();
    expect(screen.getByLabelText('Account, ana@example.com')).toBeOnTheScreen();
    expect(
      screen.getByText(
        "The last 10 are kept on this phone, and new ones are copied to Google Drive. To restore from there on another iPhone you'll need your 12 words.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each([
    ['offline', 'Waiting for internet', null],
    ['failed', 'Not yet', null],
    [
      'full',
      'Not yet',
      'Your Google storage is full, so new backups are saved on this phone only.',
    ],
    [
      'accessLost',
      'Not yet',
      'Google Drive is disconnected, so backups are saved on this phone only.',
    ],
  ] as const)('when it is %s', async (why, value, banner) => {
    problem = why;
    await saving('plain');
    await render(<BackupScreen />);
    expect(await screen.findByLabelText(`In Google Drive, ${value}`)).toBeOnTheScreen();
    expect(
      screen.getByText(
        why === 'accessLost' ? /^The last 10 are kept on this phone\. If you lose it/ : NOTHING_YET,
      ),
    ).toBeOnTheScreen();
    if (banner) expect(screen.getByText(banner)).toBeOnTheScreen();
    else expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByTestId('backup-reconnect') !== null).toBe(why === 'accessLost');
  });

  it('claims nothing until it has looked and copied', async () => {
    await turnOnPlainBackups(mockDb, localBackupTarget);
    await setBackupPlace(mockDb, 'cloud');
    let found = (_: never[]) => {};
    jest
      .spyOn(driveTarget, 'listBackups')
      .mockReturnValueOnce(new Promise((done) => (found = done)));
    await render(<BackupScreen />);
    expect(await screen.findByLabelText('In Google Drive, Not yet')).toBeOnTheScreen();
    let connected: Promise<unknown> = Promise.resolve();
    await act(async () => void (connected = connectCloud(mockDb)));
    try {
      expect(await screen.findByLabelText('In Google Drive, Copying…')).toBeOnTheScreen();
      expect(
        screen.getByText(
          'The last 10 are kept on this phone. If you lose it or delete the app, they go too.',
        ),
      ).toBeOnTheScreen();
    } finally {
      // Or the tests after this one would wait for it.
      await act(async () => {
        found([]);
        await connected;
      });
    }
    expect(await screen.findByLabelText('In Google Drive, Not yet')).toBeOnTheScreen();
    expect(screen.getByText(NOTHING_YET)).toBeOnTheScreen();
  });

  it.each([
    [
      'full',
      /^The last 10 .* New ones aren't reaching Google Drive, but the earlier ones are still there\. You can restore from there on another iPhone\.$/,
    ],
    [
      'accessLost',
      /^The last 10 are kept on this phone\. If you lose it or delete the app, they go too\.$/,
    ],
  ] as const)('does not promise new copies when it is %s', async (why, footer) => {
    await saving('plain');
    await setCloudProblem(mockDb, why);
    await render(<BackupScreen />);
    expect(await screen.findByText(footer)).toBeOnTheScreen();
    expect(screen.queryByText(/new ones are copied/)).toBeNull();
  });

  it('reconnects, and sends what was waiting', async () => {
    problem = 'accessLost';
    await saving('plain');
    connect.mockRejectedValueOnce(new CloudError('offline', 'x'));
    await render(<BackupScreen />);
    await press('backup-reconnect');
    expect(await screen.findByText(/^You're offline\./)).toBeOnTheScreen();
    problem = null;
    await press('backup-reconnect');
    expect(await screen.findByLabelText(/^In Google Drive, Today at/)).toBeOnTheScreen();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(drive.size).toBe(1);
  });

  it.each([
    ['accessLost', /^The last 10 are kept on this phone\. If you lose it/, 'Copying…'],
    // Signed in all along, so what was there still is.
    ['full', /new ones are copied to Google Drive/, 'Today at .*'],
  ] as const)('after signing in again when it was %s', async (why, footer, value) => {
    await saving('plain');
    await setCloudProblem(mockDb, why);
    let found = (_: never[]) => {};
    jest
      .spyOn(driveTarget, 'listBackups')
      .mockReturnValueOnce(new Promise((done) => (found = done)));
    await render(<BackupScreen />);
    let connected: Promise<unknown> = Promise.resolve();
    await act(async () => void (connected = connectCloud(mockDb)));
    try {
      expect(await screen.findByText(footer)).toBeOnTheScreen();
      expect(screen.getByLabelText(new RegExp(`^In Google Drive, ${value}`))).toBeOnTheScreen();
    } finally {
      await act(async () => {
        found([]);
        await connected;
      });
    }
  });

  it('disconnects at once, and says that the ones there are kept', async () => {
    await saving('plain');
    await render(<BackupScreen />);
    await press('backup-disconnect');
    expect(await screen.findByLabelText('Save to, This phone only')).toBeOnTheScreen();
    await waitFor(() =>
      expect(mockShowSnackbar).toHaveBeenCalledWith(
        'Disconnected. New backups are saved on this phone only. The ones in Google Drive are kept.',
      ),
    );
    await waitFor(() => expect(screen.queryByTestId('backup-account')).toBeNull());
    expect(drive.size).toBe(1);
  });
});

describe('Settings', () => {
  it('says that the notes are in Google Drive too, once they are', async () => {
    problem = 'offline';
    await saving('plain');
    const view = await render(<SettingsScreen />);
    expect(await screen.findByLabelText('Backup, Not encrypted')).toBeOnTheScreen();
    expect(screen.getByText('Your notes stay on this phone.')).toBeOnTheScreen();
    await view.unmount();
    problem = null;
    await copyToCloud(mockDb, localBackupTarget);
    await render(<SettingsScreen />);
    expect(
      await screen.findByText(
        'Your notes stay on this phone, and in your backups in Google Drive.',
      ),
    ).toBeOnTheScreen();
  });

  it.each([
    ['accessLost', 'Reconnect Google Drive'],
    ['full', 'Google storage is full'],
  ] as const)('shows what needs the owner: %s', async (why, value) => {
    problem = why;
    await saving('plain');
    await render(<SettingsScreen />);
    expect(await screen.findByLabelText(`Backup, ${value}`)).toBeOnTheScreen();
  });
});

describe('Restore', () => {
  const rows = () => screen.queryAllByTestId(/^restore-cloud-\d/);
  /** Backups made on another phone, with one Friend. */
  async function fromAnotherPhone(mode: 'plain' | 'encrypted') {
    await addFriend(mockDb, 'Martín');
    await saving(mode);
    const [name, file] = [...mockPhone][0]!;
    [mockPhone, mockSecrets, drive].forEach((files) => files.clear());
    drive.set(cloudFileName(name, 'bbbbbbbb', mode), file);
    mockDb = openTestDatabase().db;
    await initDatabase(mockDb);
    jest.clearAllMocks();
  }

  it('signs in only after a tap, and signs out again if nothing was chosen', async () => {
    await fromAnotherPhone('encrypted');
    const view = await render(<RestoreLayout />);
    await screen.findByTestId('restore-cloud-connect');
    expect(connect).not.toHaveBeenCalled();
    await press('restore-cloud-connect');
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(screen.getByLabelText(/^Backup from today at .*, encrypted$/)).toBeOnTheScreen();
    await view.unmount();
    await waitFor(async () => expect(await getCloudAccount(mockDb)).toBeNull());
    expect(disconnect).toHaveBeenCalledTimes(1);
  });

  it('lists one in both places once, under this phone', async () => {
    await saving('plain');
    await render(<RestoreLayout />);
    expect(await screen.findByText('No others in Google Drive.')).toBeOnTheScreen();
    expect(screen.getAllByTestId(/^restore-backup-/).length).toBe(mockPhone.size);
    expect(rows()).toHaveLength(0);
  });

  it('says when it could not look, and tries again', async () => {
    await connectCloud(mockDb);
    problem = 'offline';
    await render(<RestoreLayout />);
    expect(await screen.findByText("Couldn't look in Google Drive.")).toBeOnTheScreen();
    problem = null;
    await press('restore-cloud-retry');
    expect(await screen.findByText('No backups in Google Drive.')).toBeOnTheScreen();
  });

  it('says when a download fails, and changes nothing', async () => {
    await fromAnotherPhone('plain');
    await connectCloud(mockDb);
    await render(<RestoreLayout />);
    await screen.findByTestId('restore-cloud-0');
    problem = 'offline';
    await press('restore-cloud-0');
    expect(await screen.findByText(/^Couldn't download that backup\./)).toBeOnTheScreen();
    expect(await listFriends(mockDb)).toHaveLength(0);
    problem = null;
  });

  it.each([
    ['Save there', 'cloud', 2],
    ['This phone only', 'phone', 1],
  ] as const)(
    'asks before a Not encrypted one makes new ones go there: %s',
    async (choice, place, count) => {
      await fromAnotherPhone('plain');
      await connectCloud(mockDb);
      const view = await render(<RestoreLayout />);
      await press('restore-cloud-0');
      await waitFor(() => expect(Alert.alert).toHaveBeenCalled());
      // The notebook is empty, so this is the only question.
      expect(dialog()).toEqual([
        'Save new backups to Google Drive without encryption?',
        'Anyone with access to your Google account can read these notes.',
      ]);
      expect(await listFriends(mockDb)).toHaveLength(0);
      await answer(choice);
      await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith('/'));
      await view.unmount();
      await settled();
      expect(await listFriends(mockDb)).toHaveLength(1);
      expect(await getBackupPlace(mockDb)).toBe(place);
      expect(drive.size).toBe(count);
      await waitFor(async () =>
        expect((await getCloudAccount(mockDb)) === null).toBe(place === 'phone'),
      );
    },
  );

  it('restores nothing when App lock locks while that question is open', async () => {
    await fromAnotherPhone('plain');
    await connectCloud(mockDb);
    await setAppLock(mockDb, true);
    await render(<RestoreLayout />);
    await press('restore-cloud-0');
    await waitFor(() => expect(Alert.alert).toHaveBeenCalled());
    await act(async () => phoneStateChanged('active', true));
    await answer('Save there');
    await act(async () => unlock());
    await waitFor(() => expect(screen.getByTestId('restore-file')).toBeEnabled());
    expect(await listFriends(mockDb)).toHaveLength(0);
    await setAppLock(mockDb, false);
  });

  it('changes nothing when that question is dismissed', async () => {
    await fromAnotherPhone('plain');
    await connectCloud(mockDb);
    await render(<RestoreLayout />);
    await press('restore-cloud-0');
    await waitFor(() => expect(Alert.alert).toHaveBeenCalled());
    const options = jest.mocked(Alert.alert).mock.lastCall![3]!;
    await act(async () => options.onDismiss!());
    await waitFor(() => expect(screen.getByTestId('restore-file')).toBeEnabled());
    expect(await listFriends(mockDb)).toHaveLength(0);
    expect(await getBackupPlace(mockDb)).toBeNull();
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
  });

  it('asks once, about replacing, when that was agreed before', async () => {
    await addFriend(mockDb, 'Ana');
    await saving('plain');
    await render(<RestoreLayout />);
    await press('restore-backup-0');
    await waitFor(() => expect(Alert.alert).toHaveBeenCalled());
    expect(dialog()[0]).toBe('Replace everything in this notebook?');
    expect(dialog()[1]).not.toContain('Google');
    await answer('Replace');
    await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith('/'));
    expect(Alert.alert).not.toHaveBeenCalled();
  });
});

describe('on an iPhone', () => {
  const comeBack = () =>
    act(async () => {
      jest
        .mocked(AppState.addEventListener)
        .mock.calls.filter(([event]) => event === 'change')
        .forEach(([, listener]) => listener('active'));
    });
  beforeEach(() => {
    connect.mockResolvedValue({ result: 'connected', email: null });
    jest.mocked(offeredCloud).mockReturnValue({
      place: 'icloud',
      target: driveTarget,
      sendsLater: true,
      isUsable,
      connect,
      disconnect,
    });
    jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: () => {} } as never);
  });

  it('offers iCloud Drive without a sign-in, once it is on', async () => {
    isUsable.mockResolvedValue(false);
    await render(<BackupPlaceScreen />);
    expect(await screen.findByTestId('place-cloud')).toBeDisabled();
    expect(
      screen.getByText("Turn on iCloud Drive in the phone's settings to use it."),
    ).toBeOnTheScreen();
    isUsable.mockResolvedValue(true);
    await comeBack();
    expect(await screen.findByTestId('place-cloud')).toBeEnabled();
    expect(screen.getByText(/you can restore on another iPhone\.$/)).toBeOnTheScreen();
    expect(screen.queryByText(/Google/)).toBeNull();
  });

  it('shows iCloud Drive in Backup, with no account', async () => {
    await saving('plain');
    await render(<BackupScreen />);
    expect(await screen.findByLabelText(/^In iCloud Drive, Today at/)).toBeOnTheScreen();
    expect(screen.queryByTestId('backup-disconnect')).toBeNull();
    expect(screen.queryByText(/Google/)).toBeNull();
  });

  it('says at once that iCloud Drive is off, with nothing to press', async () => {
    await saving('plain');
    isUsable.mockResolvedValue(false);
    const view = await render(<BackupScreen />);
    expect(
      await screen.findByText(/^iCloud Drive is off on this phone, so backups/),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId('backup-reconnect')).toBeNull();
    await view.unmount();
    await render(<SettingsScreen />);
    expect(await screen.findByLabelText('Backup, iCloud Drive is off')).toBeOnTheScreen();
  });

  it('looks again in Restore when iCloud Drive was turned on', async () => {
    isUsable.mockResolvedValue(false);
    await render(<RestoreLayout />);
    expect(
      await screen.findByText(/^iCloud Drive is off on this phone\. Turn it on/),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId('restore-cloud-connect')).toBeNull();
    isUsable.mockResolvedValue(true);
    await comeBack();
    expect(await screen.findByText('No backups in iCloud Drive.')).toBeOnTheScreen();
  });
});
