import { authenticateAsync, getEnrolledLevelAsync } from 'expo-local-authentication';
import { Linking, Platform } from 'react-native';

import { authenticate, openPasscodeSettings } from '../authenticate';

jest.mock('expo-local-authentication', () => ({
  SecurityLevel: { NONE: 0, SECRET: 1 },
  getEnrolledLevelAsync: jest.fn(async () => 1),
  authenticateAsync: jest.fn(async () => ({ success: true })),
}));

beforeEach(() => jest.clearAllMocks());
afterEach(() => jest.restoreAllMocks());

it('allows with the passcode too, not only biometrics', async () => {
  expect(await authenticate('See it')).toBe('allowed');
  expect(authenticateAsync).toHaveBeenCalledWith({ promptMessage: 'See it' });
});

it('refuses when cancelled', async () => {
  jest.mocked(authenticateAsync).mockResolvedValueOnce({ success: false, error: 'user_cancel' });
  expect(await authenticate('See it')).toBe('refused');
});

it('never allows on a phone without a passcode', async () => {
  jest.mocked(getEnrolledLevelAsync).mockResolvedValueOnce(0);
  expect(await authenticate('See it')).toBe('noPasscode');
  expect(authenticateAsync).not.toHaveBeenCalled();
});

it('opens the security settings on Android, or the general ones if it has none', async () => {
  const general = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
  const security = jest.spyOn(Linking, 'sendIntent').mockResolvedValue();
  jest.replaceProperty(Platform, 'OS', 'android');
  await openPasscodeSettings();
  expect(security).toHaveBeenCalledWith('android.settings.SECURITY_SETTINGS');
  expect(general).not.toHaveBeenCalled();
  security.mockRejectedValue(new Error('no such page'));
  await openPasscodeSettings();
  expect(general).toHaveBeenCalledTimes(1);
  jest.replaceProperty(Platform, 'OS', 'ios');
  await openPasscodeSettings();
  expect(general).toHaveBeenCalledTimes(2);
  expect(security).toHaveBeenCalledTimes(2);
});
