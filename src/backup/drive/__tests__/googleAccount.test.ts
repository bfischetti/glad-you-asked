import Constants from 'expo-constants';
import { Platform } from 'react-native';

import {
  connectGoogle,
  disconnectGoogle,
  googleAccess,
  hasGoogleServices,
  isDriveOffered,
} from '../googleAccount';

const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';

const mockGoogle = {
  configure: jest.fn(),
  hasPlayServices: jest.fn(async () => true),
  signIn: jest.fn(),
  signInSilently: jest.fn(),
  getTokens: jest.fn(async () => ({ accessToken: 'token-1', idToken: '' })),
  clearCachedAccessToken: jest.fn(async () => null),
  revokeAccess: jest.fn(async () => null),
  signOut: jest.fn(async () => null),
};
jest.mock('@react-native-google-signin/google-signin', () => ({
  get GoogleSignin() {
    return mockGoogle;
  },
}));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: {} } } }));

const signedIn = (scopes = ['email', SCOPE]) => ({
  type: 'success',
  data: { scopes, user: { email: 'ana@example.com' } },
});
const withClientId = (googleClientId: unknown) => {
  Constants.expoConfig!.extra = { googleClientId };
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.replaceProperty(Platform, 'OS', 'android');
  withClientId('123.apps.googleusercontent.com');
});
afterEach(() => jest.restoreAllMocks());

it('is offered only on Android, in a build with a client ID', async () => {
  expect(isDriveOffered()).toBe(true);
  withClientId('');
  expect(isDriveOffered()).toBe(false);
  withClientId(undefined);
  expect(isDriveOffered()).toBe(false);
  await expect(connectGoogle()).rejects.toMatchObject({ problem: 'failed' });
  expect(mockGoogle.signIn).not.toHaveBeenCalled();
  withClientId('123.apps.googleusercontent.com');
  jest.replaceProperty(Platform, 'OS', 'ios');
  expect(isDriveOffered()).toBe(false);
});

it('asks for the app’s folder in Drive and nothing more, and tells which account it is', async () => {
  mockGoogle.signIn.mockResolvedValue(signedIn());
  expect(await connectGoogle()).toEqual({ result: 'connected', email: 'ana@example.com' });
  expect(mockGoogle.configure).toHaveBeenCalledWith({
    webClientId: '123.apps.googleusercontent.com',
    scopes: [SCOPE],
  });
});

it('is not connected when the owner cancels', async () => {
  mockGoogle.signIn.mockResolvedValue({ type: 'cancelled', data: null });
  expect(await connectGoogle()).toEqual({ result: 'cancelled' });
  expect(mockGoogle.signOut).not.toHaveBeenCalled();
});

it('signs out again when they don’t allow the folder, without revoking access', async () => {
  mockGoogle.signIn.mockResolvedValue(signedIn(['email']));
  expect(await connectGoogle()).toEqual({ result: 'notAllowed' });
  expect(mockGoogle.signOut).toHaveBeenCalled();
  // It could delete the Snapshots of the owner's other phones.
  expect(mockGoogle.revokeAccess).not.toHaveBeenCalled();
});

it('tells no connection from other failures', async () => {
  mockGoogle.signIn.mockRejectedValueOnce(Object.assign(new Error(), { code: '7' }));
  await expect(connectGoogle()).rejects.toMatchObject({ problem: 'offline' });
  mockGoogle.signIn.mockRejectedValueOnce(Object.assign(new Error(), { code: '10' }));
  await expect(connectGoogle()).rejects.toMatchObject({ problem: 'failed' });
  mockGoogle.signInSilently.mockRejectedValueOnce(Object.assign(new Error(), { code: '7' }));
  await expect(googleAccess.accessToken()).rejects.toMatchObject({ problem: 'offline' });
});

it('knows when the phone has no Google services, without a dialog', async () => {
  expect(await hasGoogleServices()).toBe(true);
  mockGoogle.hasPlayServices.mockRejectedValueOnce(new Error('missing'));
  expect(await hasGoogleServices()).toBe(false);
  expect(mockGoogle.hasPlayServices).toHaveBeenCalledWith({ showPlayServicesUpdateDialog: false });
});

it('gets a token without asking the owner', async () => {
  mockGoogle.signInSilently.mockResolvedValue(signedIn());
  expect(await googleAccess.accessToken()).toBe('token-1');
  expect(mockGoogle.signIn).not.toHaveBeenCalled();
});

it.each([
  ['nobody is signed in', { type: 'noSavedCredentialFound', data: null }],
  ['the folder is no longer allowed', signedIn(['email'])],
])('reports lost access when %s, without asking for a token', async (_, account) => {
  mockGoogle.signInSilently.mockResolvedValue(account);
  await expect(googleAccess.accessToken()).rejects.toMatchObject({ problem: 'accessLost' });
  // It could open a Google screen in the middle of an automatic backup.
  expect(mockGoogle.getTokens).not.toHaveBeenCalled();
});

it('drops a refused token, and forgets the account', async () => {
  await googleAccess.forgetToken('token-1');
  expect(mockGoogle.clearCachedAccessToken).toHaveBeenCalledWith('token-1');
  await disconnectGoogle();
  expect(mockGoogle.signOut).toHaveBeenCalled();
  expect(mockGoogle.revokeAccess).not.toHaveBeenCalled();
});
