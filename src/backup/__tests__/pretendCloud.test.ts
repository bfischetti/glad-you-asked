import { Platform } from 'react-native';

import { pretendCloud } from '../pretendCloud';

jest.mock('../localBackupTarget', () => ({
  folderBackupTarget: () => ({ listBackups: async () => [], upload: async () => {} }),
}));

const dev = globalThis as unknown as { __DEV__: boolean };
beforeEach(() => {
  jest.replaceProperty(Platform, 'OS', 'android');
  process.env.EXPO_PUBLIC_PRETEND_CLOUD = 'ok';
});
afterEach(() => {
  dev.__DEV__ = true;
  delete process.env.EXPO_PUBLIC_PRETEND_CLOUD;
  jest.restoreAllMocks();
});

it('is only there in development, when asked for', () => {
  expect(pretendCloud()).not.toBeNull();
  dev.__DEV__ = false;
  expect(pretendCloud()).toBeNull();
  dev.__DEV__ = true;
  delete process.env.EXPO_PUBLIC_PRETEND_CLOUD;
  expect(pretendCloud()).toBeNull();
});

it('is the one of the phone', async () => {
  expect(pretendCloud()!.place).toBe('google');
  jest.replaceProperty(Platform, 'OS', 'ios');
  expect(pretendCloud()!.place).toBe('icloud');
  expect(await pretendCloud()!.isUsable()).toBe(true);
  process.env.EXPO_PUBLIC_PRETEND_CLOUD = 'accessLost';
  expect(await pretendCloud()!.isUsable()).toBe(false);
});

it.each(['accessLost', 'full', 'offline', 'failed'] as const)('can be %s', async (problem) => {
  process.env.EXPO_PUBLIC_PRETEND_CLOUD = problem;
  await expect(pretendCloud()!.target.upload('x', new Uint8Array())).rejects.toMatchObject({
    problem,
  });
});
