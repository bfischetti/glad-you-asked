import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

import { hideAlerts } from '../hideAlerts';

jest.mock('expo', () => ({ requireOptionalNativeModule: jest.fn() }));
const alerts = { hide: jest.fn(async () => {}), show: jest.fn(async () => {}) };

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(requireOptionalNativeModule).mockReturnValue(alerts);
});
afterEach(() => jest.restoreAllMocks());

it('hides them on iOS until it is told to stop', () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  const show = hideAlerts();
  expect(requireOptionalNativeModule).toHaveBeenCalledWith('AlertWindows');
  expect(alerts.hide).toHaveBeenCalledTimes(1);
  expect(alerts.show).not.toHaveBeenCalled();
  show();
  expect(alerts.show).toHaveBeenCalledTimes(1);
});

it('does nothing on an iOS build without the module', () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  jest.mocked(requireOptionalNativeModule).mockReturnValue(null);
  expect(() => hideAlerts()()).not.toThrow();
});

it('leaves Android alone, where the lock screen covers dialogs', () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  hideAlerts()();
  expect(requireOptionalNativeModule).not.toHaveBeenCalled();
});
