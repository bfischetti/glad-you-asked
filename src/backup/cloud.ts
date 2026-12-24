import {
  connectGoogle,
  disconnectGoogle,
  googleAccess,
  hasGoogleServices,
  isDriveOffered,
} from './drive/googleAccount';
import { driveBackupTarget } from './drive/driveBackupTarget';
import { pretendCloud } from './pretendCloud';
import type { BackupTarget } from './target';

export type CloudPlace = 'icloud' | 'google';

export type CloudConnection =
  /** `email` is null where there is no account to show. */
  | { readonly result: 'connected'; readonly email: string | null }
  /** `notAllowed`: signed in, but without allowing the app's folder. */
  | { readonly result: 'cancelled' | 'notAllowed' };

/** The owner's cloud account, where copies of Snapshots can go. */
export interface Cloud {
  readonly place: CloudPlace;
  /** Its failures are `CloudError`s. */
  readonly target: BackupTarget;
  /** Whether this phone has what it needs. */
  isUsable(): Promise<boolean>;
  /** May open a sign-in: only after a tap that asks for it. Rejects with a `CloudError`. */
  connect(): Promise<CloudConnection>;
  /** Forgets the account on this phone. The Snapshots there stay. */
  disconnect(): Promise<void>;
}

const googleDrive: Cloud = {
  place: 'google',
  target: driveBackupTarget(googleAccess),
  isUsable: hasGoogleServices,
  connect: connectGoogle,
  disconnect: disconnectGoogle,
};

/** The one this build can use. Null if none is configured: then nothing may mention a cloud. */
export function offeredCloud(): Cloud | null {
  return pretendCloud() ?? (isDriveOffered() ? googleDrive : null);
}
