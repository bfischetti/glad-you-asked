import {
  allowScreenCaptureAsync,
  disableAppSwitcherProtectionAsync,
  enableAppSwitcherProtectionAsync,
  preventScreenCaptureAsync,
} from 'expo-screen-capture';
import { Platform } from 'react-native';

import { hideInAppSwitcher } from '../hideInAppSwitcher';

jest.mock('expo-screen-capture', () => ({
  preventScreenCaptureAsync: jest.fn(async () => {}),
  allowScreenCaptureAsync: jest.fn(async () => {}),
  enableAppSwitcherProtectionAsync: jest.fn(async () => {}),
  disableAppSwitcherProtectionAsync: jest.fn(async () => {}),
}));
beforeEach(() => jest.clearAllMocks());
afterEach(() => jest.restoreAllMocks());

it('keeps the blur on iOS after the Recovery phrase closes, while App lock needs it', () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  const appLock = hideInAppSwitcher('app-lock');
  const phrase = hideInAppSwitcher('recovery-phrase');
  expect(enableAppSwitcherProtectionAsync).toHaveBeenCalledTimes(1);
  phrase();
  expect(disableAppSwitcherProtectionAsync).not.toHaveBeenCalled();
  appLock();
  expect(disableAppSwitcherProtectionAsync).toHaveBeenCalledTimes(1);
  // App lock leaves screenshots alone here.
  expect(preventScreenCaptureAsync).not.toHaveBeenCalled();
});

it('secures the window on Android', () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  hideInAppSwitcher('app-lock')();
  expect(preventScreenCaptureAsync).toHaveBeenCalledWith('app-lock');
  expect(allowScreenCaptureAsync).toHaveBeenCalledWith('app-lock');
});
