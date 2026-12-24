import { requireNativeModule } from 'expo';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import type { DriveAccess } from './driveBackupTarget';
import { CloudError, type CloudProblem } from '../cloudError';

const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';

/** `extra.googleClientId` in app.json. Not a secret. Missing until the owner has made one (#43). */
function clientId(): string | undefined {
  const id: unknown = Constants.expoConfig?.extra?.googleClientId;
  return typeof id === 'string' && id !== '' ? id : undefined;
}

/** Whether this build can keep backups in Google Drive. If not, nothing may mention it. */
export const isDriveOffered = (): boolean => Platform.OS === 'android' && clientId() !== undefined;

let configured = false;

/** Loaded when first needed: the iPhone app doesn't contain it, and loading it there throws. */
function google() {
  if (!isDriveOffered()) throw new CloudError('failed', 'not in this build');
  const { GoogleSignin } =
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- Jest can't run import()
    require('@react-native-google-signin/google-signin') as typeof import('@react-native-google-signin/google-signin');
  if (!configured) GoogleSignin.configure({ webClientId: clientId(), scopes: [SCOPE] });
  configured = true;
  return GoogleSignin;
}

/** Whether the phone has the Google services that signing in needs. */
export async function hasGoogleServices(): Promise<boolean> {
  const signin = google();
  return signin.hasPlayServices({ showPlayServicesUpdateDialog: false }).catch(() => false);
}

export type GoogleConnection =
  | { readonly result: 'connected'; readonly email: string }
  /** `notAllowed`: signed in, but without allowing the app's folder in Drive. */
  | { readonly result: 'cancelled' | 'notAllowed' };

/** Opens Google's sign-in: only after a tap that asks for it. Rejects with a `CloudError`. */
export async function connectGoogle(): Promise<GoogleConnection> {
  const signin = google();
  const answer = await signin.signIn().catch(rethrow);
  if (answer.type !== 'success') return { result: 'cancelled' };
  if (!answer.data.scopes.includes(SCOPE)) {
    await disconnectGoogle().catch(() => {});
    return { result: 'notAllowed' };
  }
  return { result: 'connected', email: answer.data.user.email };
}

/**
 * Forgets the account on this phone; the Snapshots in Drive stay. Never use `revokeAccess` for
 * this: Google may then delete the app's folder, with the Snapshots of all the owner's phones.
 */
export async function disconnectGoogle(): Promise<void> {
  await google().signOut();
}

/** Google Play services' code for no connection. */
const NETWORK_ERROR = '7';

function rethrow(error: unknown): never {
  const offline = (error as { code?: unknown } | null)?.code === NETWORK_ERROR;
  throw new CloudError(offline ? 'offline' : 'failed', 'signing in did not work');
}

/** `modules/google-token`. */
interface GoogleToken {
  /** For the account that is signed in. Never opens a screen: it rejects instead. */
  getToken(scope: string): Promise<string>;
  clearToken(token: string): Promise<void>;
}

const PROBLEMS: Record<string, CloudProblem> = {
  ERR_NEEDS_SIGN_IN: 'accessLost',
  ERR_OFFLINE: 'offline',
};

/**
 * Tokens for automatic backups. Not with the sign-in library: its `getTokens` opens Google's screen
 * when access was taken away, and there is no way to turn that off.
 */
async function withTokens<T>(work: (tokens: GoogleToken) => Promise<T>): Promise<T> {
  try {
    return await work(requireNativeModule<GoogleToken>('GoogleToken'));
  } catch (error) {
    const code = String((error as { code?: unknown } | null)?.code);
    throw new CloudError(PROBLEMS[code] ?? 'failed', 'no token');
  }
}

export const googleAccess: DriveAccess = {
  accessToken: () => withTokens((tokens) => tokens.getToken(SCOPE)),
  forgetToken: (token) => withTokens((tokens) => tokens.clearToken(token)),
};
