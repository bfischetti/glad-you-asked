import { snapshotTimeFromName } from '@/domain/snapshotSchedule';

import { CloudError } from '../cloudError';
import type { BackupTarget } from '../target';

/** `modules/icloud-backups`. See docs/adr/0005. */
export interface ICloudBackups {
  /** Whether someone is signed in to iCloud, with iCloud Drive on. */
  isAvailable(): boolean;
  /** The whole file or nothing. Resolves once it is on this phone; iOS sends it later. */
  write(name: string, file: Uint8Array): Promise<void>;
  /** Also the files another phone made. Rejects if iCloud doesn't answer in time. */
  list(): Promise<ICloudFile[]>;
  /** Downloads it first if it is only in iCloud. */
  read(name: string): Promise<Uint8Array>;
  /** Does nothing if there is none. */
  delete(name: string): Promise<void>;
}

interface ICloudFile {
  readonly name: string;
  readonly isUploaded: boolean;
  /** Why iOS couldn't send it the last time it tried. */
  readonly uploadError?: 'full' | 'offline' | 'failed';
}

/**
 * How long to wait for iCloud's answer: copies run one at a time, so one without an answer would stop
 * all later ones. It may still happen afterwards, but writes and deletes keep their order.
 */
const ANSWER_MS = 60_000;

/** How long a new file is watched, and how often. iOS goes on by itself after that. */
const WATCH_MS = 60_000;
const LOOK_EVERY_MS = 2000;

/** Snapshots in the app's iCloud container. Every failure is a `CloudError`. */
export function icloudBackupTarget(icloud: ICloudBackups): BackupTarget {
  const ask = async <T>(work: () => Promise<T>): Promise<T> => {
    if (!icloud.isAvailable()) throw new CloudError('accessLost', 'iCloud Drive is off');
    try {
      return await inTime(work());
    } catch {
      // It may have been turned off meanwhile.
      throw new CloudError(icloud.isAvailable() ? 'failed' : 'accessLost', 'iCloud did not do it');
    }
  };
  const find = async (name: string) =>
    (await ask(() => icloud.list())).find((file) => file.name === name);
  const isThere = (file: ICloudFile | undefined): boolean => {
    if (file?.isUploaded) return true;
    if (file?.uploadError) throw new CloudError(file.uploadError, 'iOS could not send it');
    return false;
  };

  return {
    /**
     * Resolves once iOS says that the file is in iCloud, not when it is written. If that takes too
     * long it rejects, but iOS keeps trying: the next call with this name only looks how it went.
     */
    async upload(name, file, signal) {
      const stop = () => {
        if (signal?.aborted) throw new CloudError('failed', 'stopped');
      };
      const earlier = await find(name);
      stop();
      if (earlier) {
        if (isThere(earlier)) return;
        throw new CloudError('failed', 'not in iCloud yet');
      }
      await ask(() => icloud.write(name, file));
      const until = Date.now() + WATCH_MS;
      while (Date.now() < until) {
        stop();
        if (isThere(await find(name))) return;
        await pause(LOOK_EVERY_MS, signal);
      }
      throw new CloudError('failed', 'not in iCloud yet');
    },

    async listBackups() {
      return (await ask(() => icloud.list())).flatMap(({ name, isUploaded }) => {
        const createdAt = snapshotTimeFromName(name);
        return createdAt ? [{ name, createdAt, arrived: isUploaded }] : [];
      });
    },

    download: (name) => ask(() => icloud.read(name)),

    delete: (name) => ask(() => icloud.delete(name)),
  };
}

function inTime<T>(work: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('no answer')), ANSWER_MS);
    work.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

/** Ends early when it is stopped. */
const pause = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal?.addEventListener('abort', done);
  });
