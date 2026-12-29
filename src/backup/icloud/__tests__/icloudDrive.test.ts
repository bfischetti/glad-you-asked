import { requireOptionalNativeModule } from 'expo';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { icloudDrive } from '../icloudDrive';
import { fakeICloud } from '../fakeICloud';

jest.mock('expo', () => ({ requireOptionalNativeModule: jest.fn() }));
jest.mock('expo-constants', () => ({ expoConfig: { extra: {} } }));

const ID = 'iCloud.com.example.app';
const extra = Constants.expoConfig!.extra!;
const fake = fakeICloud();

beforeEach(() => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  extra.icloudContainerId = ID;
  fake.available = true;
  jest.mocked(requireOptionalNativeModule).mockReturnValue(fake.icloud);
});
afterEach(() => void jest.restoreAllMocks());

it('is offered only on an iPhone, with a container, in a build that has the module', () => {
  expect(icloudDrive()).toMatchObject({ place: 'icloud', sendsLater: true });
  jest.mocked(requireOptionalNativeModule).mockReturnValue(null);
  expect(icloudDrive()).toBeNull();
  jest.mocked(requireOptionalNativeModule).mockReturnValue(fake.icloud);
  delete extra.icloudContainerId;
  expect(icloudDrive()).toBeNull();
  extra.icloudContainerId = ID;
  jest.replaceProperty(Platform, 'OS', 'android');
  expect(icloudDrive()).toBeNull();
});

it('is connected whenever iCloud Drive is on, without an account to show', async () => {
  expect(await icloudDrive()!.connect()).toEqual({ result: 'connected', email: null });
  fake.available = false;
  expect(await icloudDrive()!.isUsable()).toBe(false);
  await expect(icloudDrive()!.connect()).rejects.toMatchObject({ problem: 'accessLost' });
});

describe('the config plugin', () => {
  type Config = {
    extra?: object;
    mods?: { ios?: { entitlements?: (mod: object) => Promise<{ modResults: object }> } };
  };
  const plugin = jest.requireActual<(config: object) => Config>(
    '../../../../plugins/withICloudBackups',
  );

  it('changes nothing without a container', () => {
    const config = { name: 'x', slug: 'x', extra: {} };
    expect(plugin(config)).toEqual({ name: 'x', slug: 'x', extra: {} });
  });

  it('adds the entitlements for the container, and keeps the others', async () => {
    const config = plugin({ name: 'x', slug: 'x', extra: { icloudContainerId: ID } });
    const { modResults } = await config.mods!.ios!.entitlements!({
      ...config,
      modResults: { other: true },
      modRequest: {},
    });
    expect(modResults).toEqual({
      other: true,
      'com.apple.developer.icloud-container-identifiers': [ID],
      'com.apple.developer.icloud-container-environment': 'Production',
      'com.apple.developer.icloud-services': ['CloudDocuments'],
      'com.apple.developer.ubiquity-container-identifiers': [ID],
    });
  });
});
