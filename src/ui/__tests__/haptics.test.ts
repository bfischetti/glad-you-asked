import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

import { haptic } from '../haptics';

jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  performAndroidHapticsAsync: jest.fn(() => Promise.resolve()),
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
  AndroidHaptics: {
    Confirm: 'confirm',
    Reject: 'reject',
    Clock_Tick: 'clock-tick',
    Long_Press: 'long-press',
  },
}));

beforeEach(() => jest.clearAllMocks());
afterEach(() => jest.restoreAllMocks());

describe('haptic', () => {
  it('plays the matching iOS feedback', () => {
    haptic('success');
    haptic('warning');
    haptic('error');
    haptic('selection');
    expect(jest.mocked(Haptics.notificationAsync).mock.calls).toEqual([
      ['success'],
      ['warning'],
      ['error'],
    ]);
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
  });

  it('uses only the Android calls that follow the touch feedback setting', () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    haptic('success');
    haptic('warning');
    haptic('error');
    haptic('selection');
    expect(jest.mocked(Haptics.performAndroidHapticsAsync).mock.calls).toEqual([
      ['confirm'],
      ['long-press'],
      ['reject'],
      ['clock-tick'],
    ]);
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
    expect(Haptics.selectionAsync).not.toHaveBeenCalled();
  });

  it('is silent on devices that have none', async () => {
    jest.mocked(Haptics.selectionAsync).mockRejectedValueOnce(new Error('unavailable'));
    expect(() => haptic('selection')).not.toThrow();
    await Promise.resolve();
  });
});
