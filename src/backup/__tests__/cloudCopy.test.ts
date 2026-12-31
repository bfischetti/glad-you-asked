/** @jest-environment node */
import { initDatabase } from '@/db';
import {
  getArrivedCopy,
  getCloudProblem,
  getPhoneId,
  getUnsettledFile,
  getWaitingCopy,
  setBackupPlace,
  setWaitingCopy,
} from '@/db/cloudBackup';
import { clearBackupMode, setBackupMode, type BackupMode } from '@/db/settings';
import { openTestDatabase } from '@/db/testing/node-sqlite';
import type { SqlDatabase } from '@/db/tx';
import { cloudFileName, snapshotFileName, snapshotTimeFromName } from '@/domain/snapshotSchedule';

import { offeredCloud, type Cloud } from '../cloud';
import { copyToCloud, isCopying } from '../cloudCopy';
import { CloudError } from '../cloudError';
import type { BackupTarget } from '../target';

jest.mock('../cloud', () => ({ offeredCloud: jest.fn() }));
jest.mock('expo-crypto', () => ({
  ...jest.requireActual<object>('@/backup/testing/expoCryptoAes'),
  getRandomBytes: (length: number) => jest.requireActual('node:crypto').randomBytes(length),
}));

const day = (n: number, hour = 9) => new Date(Date.UTC(2026, 11, n, hour));

function memory() {
  const files = new Map<string, Uint8Array>();
  const target = {
    upload: jest.fn(async (name: string, file: Uint8Array, _signal?: AbortSignal) => {
      files.set(name, file);
    }),
    listBackups: jest.fn(async () =>
      [...files.keys()].flatMap((name) => {
        const createdAt = snapshotTimeFromName(name);
        return createdAt ? [{ name, createdAt }] : [];
      }),
    ),
    download: jest.fn(async (name: string) => files.get(name)!),
    delete: jest.fn(async (name: string) => void files.delete(name)),
  } satisfies BackupTarget;
  return { files, target };
}

let db: SqlDatabase;
let phone: ReturnType<typeof memory>;
let cloud: ReturnType<typeof memory>;
let id: string;

/** A Snapshot was made on this phone and waits to be copied. Returns its name in the cloud. */
async function made(at: Date, mode: BackupMode = 'encrypted') {
  const name = snapshotFileName(at);
  phone.files.set(name, new Uint8Array([at.getUTCDate()]));
  await setWaitingCopy(db, { name, mode, at });
  return cloudFileName(name, id, mode);
}

/** The next upload hangs until it is stopped or let through. The file may arrive either way. */
function holdUpload({ arrives }: { arrives: boolean }) {
  let finish = () => {};
  let started = () => {};
  const sending = new Promise<void>((resolve) => (started = resolve));
  cloud.target.upload.mockImplementationOnce(
    (name, file, signal) =>
      new Promise((resolve, reject) => {
        const store = () => void cloud.files.set(name, file);
        finish = () => (store(), resolve());
        signal!.addEventListener('abort', () => {
          if (arrives) store();
          reject(new CloudError('offline', 'stopped'));
        });
        started();
      }),
  );
  return { sending, finish: () => finish() };
}

beforeEach(async () => {
  db = openTestDatabase().db;
  await initDatabase(db);
  phone = memory();
  cloud = memory();
  jest.mocked(offeredCloud).mockReturnValue({ target: cloud.target } as unknown as Cloud);
  id = await getPhoneId(db, () => 'aaaaaaaa');
  await setBackupMode(db, 'encrypted');
  await setBackupPlace(db, 'cloud');
});

it('copies the newest Snapshot, and says so only once it has arrived', async () => {
  await made(day(1));
  const newest = await made(day(2));
  const upload = holdUpload({ arrives: true });
  const copying = copyToCloud(db, phone.target);
  await upload.sending;
  expect(isCopying()).toBe(true);
  expect(await getArrivedCopy(db)).toBeNull();
  upload.finish();
  await copying;
  expect([...cloud.files]).toEqual([[newest, new Uint8Array([2])]]);
  expect(await getArrivedCopy(db)).toEqual({ at: day(2), mode: 'encrypted' });
  expect(await getWaitingCopy(db)).toBeNull();
  expect(isCopying()).toBe(false);
  await copyToCloud(db, phone.target);
  expect(cloud.target.upload).toHaveBeenCalledTimes(1);
});

it('sends nothing until the owner has chosen the cloud', async () => {
  await setBackupPlace(db, 'phone');
  await made(day(1));
  await copyToCloud(db, phone.target);
  expect(cloud.target.upload).not.toHaveBeenCalled();
  // Nor later, when they do: only new ones go.
  await setBackupPlace(db, 'cloud');
  await copyToCloud(db, phone.target);
  expect(cloud.target.upload).not.toHaveBeenCalled();
});

it('keeps why it failed, tries again, and remembers since when it is behind', async () => {
  await made(day(1));
  cloud.target.upload.mockRejectedValueOnce(new CloudError('full', 'no room'));
  await copyToCloud(db, phone.target);
  expect(await getCloudProblem(db)).toBe('full');
  await made(day(2));
  expect((await getWaitingCopy(db))!.since).toEqual(day(1));
  await copyToCloud(db, phone.target);
  expect(await getCloudProblem(db)).toBeNull();
  expect(await getArrivedCopy(db)).toEqual({ at: day(2), mode: 'encrypted' });
});

it('sends one made meanwhile next, behind only since then', async () => {
  await made(day(1));
  const upload = holdUpload({ arrives: true });
  const copying = copyToCloud(db, phone.target);
  await upload.sending;
  const next = await made(day(2));
  upload.finish();
  await copying;
  expect(await getWaitingCopy(db)).toMatchObject({ since: day(2) });
  await copyToCloud(db, phone.target);
  expect(cloud.files.has(next)).toBe(true);
});

it('keeps this phone’s last 10 and never deletes another phone’s', async () => {
  const others = [
    cloudFileName(snapshotFileName(day(1)), 'bbbbbbbb', 'plain'),
    snapshotFileName(day(1)),
  ];
  others.forEach((name) => cloud.files.set(name, new Uint8Array()));
  for (let n = 2; n <= 13; n++) {
    await made(day(n));
    await copyToCloud(db, phone.target);
  }
  expect(cloud.files.size).toBe(12);
  others.forEach((name) => expect(cloud.files.has(name)).toBe(true));
  expect(cloud.files.has(cloudFileName(snapshotFileName(day(3)), id, 'encrypted'))).toBe(false);
});

describe.each([
  ['Encrypted', () => setBackupMode(db, 'encrypted')],
  ['this phone only', () => setBackupPlace(db, 'phone')],
  ['no backups', () => clearBackupMode(db)],
])('after switching to %s', (_, change) => {
  const switchOver = async () => {
    await change();
    await copyToCloud(db, phone.target);
  };

  beforeEach(() => setBackupMode(db, 'plain'));

  it('does not send a Not encrypted Snapshot that was waiting', async () => {
    await made(day(1), 'plain');
    await switchOver();
    await copyToCloud(db, phone.target);
    expect(cloud.target.upload).not.toHaveBeenCalled();
    expect(await getWaitingCopy(db)).toBeNull();
  });

  it.each([true, false])('takes back one on its way (it arrives anyway: %s)', async (arrives) => {
    await made(day(1), 'plain');
    const upload = holdUpload({ arrives });
    void copyToCloud(db, phone.target);
    await upload.sending;
    await switchOver();
    expect(cloud.files.size).toBe(0);
    expect(await getUnsettledFile(db)).toBeNull();
    expect(await getArrivedCopy(db)).toBeNull();
    // Stopping it was no problem to tell the owner about.
    expect(await getCloudProblem(db)).toBeNull();
  });
});

it('takes back one that finished arriving just as the owner switched', async () => {
  await setBackupMode(db, 'plain');
  await made(day(1), 'plain');
  cloud.target.upload.mockImplementationOnce(async (name, file) => {
    cloud.files.set(name, file);
    await setBackupMode(db, 'encrypted');
  });
  await copyToCloud(db, phone.target);
  expect(cloud.files.size).toBe(0);
  expect(await getArrivedCopy(db)).toBeNull();
});

it('takes it back later if that fails, before anything else is sent', async () => {
  await setBackupMode(db, 'plain');
  const plain = await made(day(1), 'plain');
  const upload = holdUpload({ arrives: true });
  void copyToCloud(db, phone.target);
  await upload.sending;
  cloud.target.delete.mockRejectedValueOnce(new CloudError('offline', 'no answer'));
  await setBackupMode(db, 'encrypted');
  await copyToCloud(db, phone.target);
  expect(await getUnsettledFile(db)).toBe(plain);
  // As when the app is opened again.
  const encrypted = await made(day(2));
  await copyToCloud(db, phone.target);
  expect([...cloud.files.keys()]).toEqual([encrypted]);
});

it('never rejects when this phone can’t read its own file', async () => {
  await made(day(1));
  phone.target.download.mockRejectedValueOnce(new Error('disk'));
  await copyToCloud(db, phone.target);
  expect(await getCloudProblem(db)).toBe('failed');
});

it('does nothing in a build without a cloud, even if one was chosen', async () => {
  jest.mocked(offeredCloud).mockReturnValue(null);
  await made(day(1));
  await copyToCloud(db, phone.target);
  expect(cloud.target.upload).not.toHaveBeenCalled();
  expect(await getCloudProblem(db)).toBeNull();
});
