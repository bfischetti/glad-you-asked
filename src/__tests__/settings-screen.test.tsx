import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo, Alert, AppState, Linking, Platform } from 'react-native';

import SettingsScreen from '../../app/settings';
import TimingScreen from '../../app/settings/[timing]';
import type { BindValue, SqlDatabase } from '@/db/tx';
import { t } from '@/i18n';
import { loadAppLock } from '@/security/appLock';
import { authenticate, openPasscodeSettings } from '@/security/authenticate';
import { motion } from '@/theme/tokens';

const mockPush = jest.fn();
let mockParams: { timing?: string } = {};
let mockDb: SqlDatabase;

jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    Stack: { Screen: () => null },
    useRouter: () => ({ push: mockPush }),
    useLocalSearchParams: () => mockParams,
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
  };
});
jest.mock('@/security/authenticate', () => ({
  authenticate: jest.fn(),
  openPasscodeSettings: jest.fn(),
}));
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
let mockPermission = { granted: true, canAskAgain: true, status: 'granted' };
jest.mock('expo-notifications', () => ({ getPermissionsAsync: async () => mockPermission }));
jest.mock('expo-application', () => ({
  nativeApplicationVersion: '1.0.0',
  nativeBuildVersion: '12',
}));
jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

/** A `setting` table in memory. */
function fakeDatabase(): SqlDatabase & { rows: Map<string, string> } {
  const rows = new Map<string, string>();
  return {
    rows,
    async execAsync() {},
    async getFirstAsync<T>(_sql: string, [key]: BindValue[] = []) {
      const value = rows.get(String(key));
      return value === undefined ? null : ({ value } as T);
    },
    async getAllAsync() {
      return [];
    },
    async runAsync(_sql, [key, value]) {
      rows.set(String(key), String(value));
      return { changes: 1, lastInsertRowId: rows.size };
    },
    withTransactionAsync: (task) => task(),
  };
}

let db: ReturnType<typeof fakeDatabase>;
beforeEach(() => {
  mockPush.mockClear();
  mockParams = {};
  mockPermission = { granted: true, canAskAgain: true, status: 'granted' };
  db = fakeDatabase();
  mockDb = db;
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

const row = (label: string, value: string) => t('settings.rowA11y', { label, value });
const before = (value: string) => row(t('settings.before.title'), value);
const after = (value: string) => row(t('settings.after.title'), value);

describe('Settings', () => {
  it('shows the default timings on a fresh install', async () => {
    await render(<SettingsScreen />);
    expect(await screen.findByLabelText(before('2 hours'))).toBeOnTheScreen();
    expect(screen.getByLabelText(after('3 hours'))).toBeOnTheScreen();
  });

  it('shows the version', async () => {
    await render(<SettingsScreen />);
    expect(
      await screen.findByLabelText(row(t('settings.version'), '1.0.0 (12)')),
    ).toBeOnTheScreen();
  });

  describe('App lock', () => {
    const appLock = () => screen.getByTestId('app-lock-switch');
    const phoneSays = (...answers: Awaited<ReturnType<typeof authenticate>>[]) => {
      jest.mocked(authenticate).mockReset();
      answers.forEach((answer) => jest.mocked(authenticate).mockResolvedValueOnce(answer));
    };
    beforeEach(() => loadAppLock(db));

    it('is off at first, and asks for the passcode to turn on and off', async () => {
      phoneSays('allowed', 'allowed');
      await render(<SettingsScreen />);
      expect(appLock()).not.toBeChecked();
      await fireEvent.press(appLock());
      expect(appLock()).toBeChecked();
      expect(db.rows.get('app_lock')).toBe('on');
      await fireEvent.press(appLock());
      expect(appLock()).not.toBeChecked();
      expect(db.rows.get('app_lock')).toBe('off');
      expect(jest.mocked(authenticate).mock.calls).toEqual([
        ['Turn on App lock'],
        ['Turn off App lock'],
      ]);
    });

    it.each(['on', 'off'])('stays %s when that is refused', async (stored) => {
      db.rows.set('app_lock', stored);
      await loadAppLock(db);
      phoneSays('refused');
      await render(<SettingsScreen />);
      await fireEvent.press(appLock());
      expect(db.rows.get('app_lock')).toBe(stored);
      expect(appLock().props.accessibilityState.checked).toBe(stored === 'on');
    });

    it('explains that the phone needs a passcode, and opens its settings', async () => {
      const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
      phoneSays('noPasscode');
      await render(<SettingsScreen />);
      await fireEvent.press(appLock());
      expect(alert).toHaveBeenCalledWith(
        'Set a passcode first',
        "App lock uses this phone's passcode, and it doesn't have one yet.",
        expect.anything(),
        expect.anything(),
      );
      await act(async () => alert.mock.lastCall![2]![1]!.onPress!());
      expect(openPasscodeSettings).toHaveBeenCalledTimes(1);
      expect(appLock()).not.toBeChecked();
    });

    it('stays off, and says so, when it cannot be saved', async () => {
      phoneSays('allowed');
      await render(<SettingsScreen />);
      jest.spyOn(db, 'runAsync').mockRejectedValue(new Error('disk'));
      await fireEvent.press(appLock());
      expect(screen.getByText("Couldn't save the setting. Try again.")).toBeOnTheScreen();
      expect(appLock()).not.toBeChecked();
    });
  });

  it('says whether backups are on, off at first, and opens them', async () => {
    const { unmount } = await render(<SettingsScreen />);
    await fireEvent.press(await screen.findByLabelText('Backup, Off'));
    expect(mockPush).toHaveBeenCalledWith('/settings/backup');
    await unmount();
    db.rows.set('backup_mode', 'plain');
    const { unmount: close } = await render(<SettingsScreen />);
    expect(await screen.findByLabelText('Backup, Not encrypted')).toBeOnTheScreen();
    await close();
    db.rows.set('backup_failed_at', '2026-12-23T10:00:00.000Z');
    await render(<SettingsScreen />);
    expect(await screen.findByLabelText('Backup, Last backup failed')).toBeOnTheScreen();
  });

  it('says reminders are off, opens the phone settings, and notices them back on', async () => {
    mockPermission = { granted: false, canAskAgain: false, status: 'denied' };
    const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    const listen = jest
      .spyOn(AppState, 'addEventListener')
      .mockReturnValue({ remove: jest.fn() } as never);
    await render(<SettingsScreen />);
    await fireEvent.press(
      await screen.findByLabelText('Reminders are off for this app., Open phone settings'),
    );
    expect(open).toHaveBeenCalled();

    mockPermission = { granted: true, canAskAgain: true, status: 'granted' };
    await act(async () => listen.mock.calls.forEach(([, onChange]) => onChange('active')));
    expect(screen.queryByTestId('settings-reminders-off')).toBeNull();
  });

  it('says nothing about reminders before the owner was asked', async () => {
    mockPermission = { granted: false, canAskAgain: true, status: 'denied' };
    await render(<SettingsScreen />);
    await screen.findByLabelText(before('2 hours'));
    await act(async () => {});
    expect(screen.queryByTestId('settings-reminders-off')).toBeNull();
  });

  it('pushes the picker screen on iOS', async () => {
    await render(<SettingsScreen />);
    await fireEvent.press(await screen.findByLabelText(after('3 hours')));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/settings/[timing]',
      params: { timing: 'after' },
    });
  });

  describe('on Android', () => {
    beforeEach(() => {
      jest.replaceProperty(Platform, 'OS', 'android');
    });

    it('picks a timing in a dialog that then closes, and stores it', async () => {
      await render(<SettingsScreen />);
      await fireEvent.press(await screen.findByLabelText(before('2 hours')));
      expect(screen.getByLabelText('2 hours before')).toBeChecked();
      expect(screen.getByText(t('settings.pickerFooter'))).toBeOnTheScreen();

      await fireEvent.press(screen.getByLabelText('3 hours before'));
      expect(await screen.findByLabelText(before('3 hours'))).toBeOnTheScreen();
      expect(screen.queryByText(t('settings.pickerFooter'))).toBeNull();
      expect([...db.rows.values()]).toEqual(['3h']);
    });

    it('changes nothing when the dialog is cancelled', async () => {
      await render(<SettingsScreen />);
      await fireEvent.press(await screen.findByLabelText(before('2 hours')));
      await fireEvent.press(screen.getByText(t('common.cancel')));
      expect(screen.queryByText(t('settings.pickerFooter'))).toBeNull();
      expect(db.rows.size).toBe(0);
    });

    it('goes back to the old value and says so when saving fails', async () => {
      jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
      await render(<SettingsScreen />);
      const beforeRow = await screen.findByLabelText(before('2 hours'));
      db.runAsync = () => Promise.reject(new Error('disk full'));

      jest.useFakeTimers();
      await fireEvent.press(beforeRow);
      await fireEvent.press(screen.getByLabelText('1 hour before'));
      expect(screen.getByLabelText(before('2 hours'))).toBeOnTheScreen();
      const message = t('snackbar.settingFailed');
      expect(screen.getByText(message)).toBeOnTheScreen();
      expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith(message);

      await act(async () => jest.advanceTimersByTime(motion.snackbarMs));
      expect(screen.queryByText(message)).toBeNull();
    });
  });
});

describe('timing picker screen (iOS)', () => {
  it('checks the stored option and moves the check when another is chosen', async () => {
    mockParams = { timing: 'after' };
    await render(<TimingScreen />);
    await waitFor(() => expect(screen.getByLabelText('3 hours after')).toBeChecked());

    await fireEvent.press(screen.getByLabelText(/^Next morning/));
    expect(screen.getByLabelText(/^Next morning/)).toBeChecked();
    expect(screen.getByLabelText('3 hours after')).not.toBeChecked();
    expect(screen.getAllByTestId('row-separator')).toHaveLength(3);
    expect([...db.rows.values()]).toEqual(['nextMorning']);
  });

  it('explains the quiet window and that planned Meetups keep their reminders', async () => {
    mockParams = { timing: 'after' };
    await render(<TimingScreen />);
    expect(screen.getByText(/^If that's between .+ and .+, you'll get it at/)).toBeOnTheScreen();
    expect(screen.getByText(t('settings.pickerFooter'))).toBeOnTheScreen();
  });
});
