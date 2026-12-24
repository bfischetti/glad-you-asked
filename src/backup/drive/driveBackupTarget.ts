import { snapshotTimeFromName } from '@/domain/snapshotSchedule';

import type { BackupTarget } from '../target';
import { CloudError, type CloudProblem } from '../cloudError';

const FILES = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';

/** Backups run one at a time, so a request that never ends would stop all later ones. For all of it. */
const TIMEOUT_MS = 60_000;

export interface DriveAccess {
  /** A token for the app's folder in Drive, without asking the owner anything. */
  accessToken(): Promise<string>;
  /** Google refused this token: the next one has to be new. */
  forgetToken(token: string): Promise<void>;
}

interface DriveFile {
  readonly id: string;
  readonly name: string;
}

/**
 * Snapshots in the hidden folder that Google Drive keeps for this app. Only the app can see it.
 * Every failure is a `CloudError`. It lists and deletes the files of all the owner's phones.
 */
export function driveBackupTarget(access: DriveAccess, fetch = globalThis.fetch): BackupTarget {
  /** `read` gets the body, within the same time limit. */
  async function send<T>(
    url: string,
    init: RequestInit,
    read: (response: Response) => Promise<T>,
  ): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      const abort = new AbortController();
      const stop = () => abort.abort();
      if (init.signal?.aborted) stop();
      init.signal?.addEventListener('abort', stop);
      const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
      try {
        const token = await unlessAborted(access.accessToken(), abort.signal);
        const response = await fetch(url, {
          ...init,
          headers: { ...init.headers, Authorization: `Bearer ${token}` },
          signal: abort.signal,
        }).catch(() => {
          throw new CloudError('offline', 'no answer');
        });
        if (response.ok) return await read(response);
        if (response.status !== 401) throw await refusal(response);
        await unlessAborted(access.forgetToken(token), abort.signal);
        if (attempt === 2) throw new CloudError('accessLost', 'two tokens were refused');
      } catch (error) {
        if (error instanceof CloudError) throw error;
        throw new CloudError('failed', 'the request did not finish');
      } finally {
        clearTimeout(timer);
        init.signal?.removeEventListener('abort', stop);
      }
    }
  }

  async function files(): Promise<DriveFile[]> {
    const found: DriveFile[] = [];
    let pageToken: string | undefined;
    do {
      const query = new URLSearchParams({
        spaces: 'appDataFolder',
        fields: 'nextPageToken,files(id,name)',
        pageSize: '100',
        ...(pageToken && { pageToken }),
      });
      const page = await send(
        `${FILES}?${query}`,
        {},
        (response) => response.json() as Promise<{ files: DriveFile[]; nextPageToken?: string }>,
      );
      found.push(...page.files);
      pageToken = page.nextPageToken;
    } while (pageToken);
    return found;
  }

  return {
    // One request with the name and the whole file: Drive stores all of it or nothing.
    async upload(name, file, signal) {
      const { body, contentType } = multipart({ name, parents: ['appDataFolder'] }, file);
      await send(
        `${UPLOAD}?uploadType=multipart&fields=id`,
        { method: 'POST', headers: { 'Content-Type': contentType }, body, signal },
        async () => {},
      );
    },

    async listBackups() {
      const all = await files();
      return [...new Set(all.map(({ name }) => name))].flatMap((name) => {
        const createdAt = snapshotTimeFromName(name);
        return createdAt ? [{ name, createdAt }] : [];
      });
    },

    async download(name) {
      const file = (await files()).find((candidate) => candidate.name === name);
      if (!file) throw new CloudError('failed', 'the file is gone');
      return send(
        `${FILES}/${encodeURIComponent(file.id)}?alt=media`,
        {},
        async (response) => new Uint8Array(await response.arrayBuffer()),
      );
    },

    // Drive allows several files with one name.
    async delete(name) {
      for (const file of await files()) {
        if (file.name !== name) continue;
        await send(`${FILES}/${encodeURIComponent(file.id)}`, { method: 'DELETE' }, async () => {});
      }
    },
  };
}

const PROBLEMS: Readonly<Record<string, CloudProblem>> = {
  storageQuotaExceeded: 'full',
  insufficientPermissions: 'accessLost',
  insufficientFilePermissions: 'accessLost',
  ACCESS_TOKEN_SCOPE_INSUFFICIENT: 'accessLost',
};

async function refusal(response: Response): Promise<CloudError> {
  const answer = (await response.json().catch(() => null)) as {
    error?: { errors?: { reason?: string }[]; details?: { reason?: string }[] };
  } | null;
  const reasons = [...(answer?.error?.errors ?? []), ...(answer?.error?.details ?? [])];
  const problem = reasons.map(({ reason }) => PROBLEMS[reason ?? '']).find(Boolean);
  return new CloudError(problem ?? 'failed', `status ${response.status}`);
}

/** The file's details and its bytes in one body, as Drive's multipart upload takes them. */
function multipart(details: object, file: Uint8Array) {
  // Not in any Snapshot: it would have to follow a line break, which the notebook's JSON escapes,
  // and in an encrypted one those 20 bytes won't come up by chance.
  const boundary = 'gyasnap-boundary';
  const encoder = new TextEncoder();
  const start = encoder.encode(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
      `${JSON.stringify(details)}\r\n` +
      `--${boundary}\r\nContent-Type: application/octet-stream\r\n\r\n`,
  );
  const end = encoder.encode(`\r\n--${boundary}--`);
  const body = new Uint8Array(start.length + file.length + end.length);
  body.set(start);
  body.set(file, start.length);
  body.set(end, start.length + file.length);
  return { body, contentType: `multipart/related; boundary=${boundary}` };
}

/** For work that can't be stopped itself, such as asking Google for a token. */
function unlessAborted<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const stop = () => reject(new CloudError('failed', 'took too long, or stopped'));
    if (signal.aborted) stop();
    signal.addEventListener('abort', stop);
    work.then(resolve, reject).finally(() => signal.removeEventListener('abort', stop));
  });
}
