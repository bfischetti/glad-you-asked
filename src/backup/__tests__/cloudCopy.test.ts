/** @jest-environment node */
import { initDatabase } from '@/db';
import {
  chooseCloud,
  copiesToCloud,
  getArrivedCopy,
  getCloudProblem,
  getPhoneId,
  getUnsettledFile,
  getWaitingCopy,
  setWaitingCopy,
} from '@/db/cloudBackup';
import { setBackupMode, type BackupMode } from '@/db/settings';
import { openTestDatabase } from '@/db/testing/node-sqlite';
import type { SqlDatabase } from '@/db/tx';
import { cloudFileName, snapshotFileName, snapshotTimeFromName } from '@/domain/snapshotSchedule';

import { copyToCloud, isCopying, stopCopying, stopPlainCopy } from '../cloudCopy';
import { CloudError } from '../cloudError';
import type { BackupTarget } from '../target';

jest.mock('expo-crypto', () => ({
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
let between: { phone: BackupTarget; cloud: BackupTarget };
let id: string;

/** A Snapshot was made on this phone and waits to be copied. Returns its name in the cloud. */
async function made(at: Date, mode: BackupMode = 'encrypted') {
  const name = snapshotFileName(at);
  phone.files.set(name, new Uint8Array([at.getUTCDate()]));
  await setWaitingCopy(db, { name, mode, at });
  return cloudFileName(name, id);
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
  between = { phone: phone.target, cloud: cloud.target };
  id = await getPhoneId(db, () => 'aaaaaaaa');
  await setBackupMode(db, 'encrypted');
  await chooseCloud(db);
});

it('copies the newest Snapshot, and says so only once it has arrived', async () => {
  await made(day(1));
  const newest = await made(day(2));
  const upload = holdUpload({ arrives: true });
  const copying = copyToCloud(db, between);
  await upload.sending;
  expect(isCopying()).toBe(true);
  expect(await getArrivedCopy(db)).toBeNull();
  upload.finish();
  await copying;
  expect([...cloud.files]).toEqual([[newest, new Uint8Array([2])]]);
  expect(await getArrivedCopy(db)).toEqual({ at: day(2), mode: 'encrypted' });
  expect(await getWaitingCopy(db)).toBeNull();
  expect(isCopying()).toBe(false);
  await copyToCloud(db, between);
  expect(cloud.target.upload).toHaveBeenCalledTimes(1);
});

it('sends nothing until the owner has chosen the cloud', async () => {
  await stopCopying(db, between);
  expect(await copiesToCloud(db)).toBe(false);
  await made(day(1));
  await copyToCloud(db, between);
  expect(cloud.target.upload).not.toHaveBeenCalled();
  // Nor later, when they do: only new ones go.
  await chooseCloud(db);
  await copyToCloud(db, between);
  expect(cloud.target.upload).not.toHaveBeenCalled();
});

it('keeps why it failed, tries again, and remembers since when it is behind', async () => {
  await made(day(1));
  cloud.target.upload.mockRejectedValueOnce(new CloudError('full', 'no room'));
  await copyToCloud(db, between);
  expect(await getCloudProblem(db)).toBe('full');
  await made(day(2));
  expect((await getWaitingCopy(db))!.since).toEqual(day(1));
  await copyToCloud(db, between);
  expect(await getCloudProblem(db)).toBeNull();
  expect(await getArrivedCopy(db)).toEqual({ at: day(2), mode: 'encrypted' });
});

it('sends one made meanwhile next, behind only since then', async () => {
  await made(day(1));
  const upload = holdUpload({ arrives: true });
  const copying = copyToCloud(db, between);
  await upload.sending;
  const next = await made(day(2));
  upload.finish();
  await copying;
  expect(await getWaitingCopy(db)).toMatchObject({ since: day(2) });
  await copyToCloud(db, between);
  expect(cloud.files.has(next)).toBe(true);
});

it('keeps this phone’s last 10 and never deletes another phone’s', async () => {
  const others = [cloudFileName(snapshotFileName(day(1)), 'bbbbbbbb'), snapshotFileName(day(1))];
  others.forEach((name) => cloud.files.set(name, new Uint8Array()));
  for (let n = 2; n <= 13; n++) {
    await made(day(n));
    await copyToCloud(db, between);
  }
  expect(cloud.files.size).toBe(12);
  others.forEach((name) => expect(cloud.files.has(name)).toBe(true));
  expect(cloud.files.has(cloudFileName(snapshotFileName(day(3)), id))).toBe(false);
});

describe.each([
  ['Encrypted', async () => (await setBackupMode(db, 'encrypted'), stopPlainCopy(db, between))],
  ['this phone only', () => stopCopying(db, between)],
])('after switching to %s', (_, switchOver) => {
  beforeEach(() => setBackupMode(db, 'plain'));

  it('does not send a Not encrypted Snapshot that was waiting', async () => {
    await made(day(1), 'plain');
    await switchOver();
    await copyToCloud(db, between);
    expect(cloud.target.upload).not.toHaveBeenCalled();
    expect(await getWaitingCopy(db)).toBeNull();
  });

  it.each([true, false])('takes back one on its way (it arrives anyway: %s)', async (arrives) => {
    await made(day(1), 'plain');
    const upload = holdUpload({ arrives });
    void copyToCloud(db, between);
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
  await copyToCloud(db, between);
  expect(cloud.files.size).toBe(0);
  expect(await getArrivedCopy(db)).toBeNull();
});

it('takes it back later if that fails, before anything else is sent', async () => {
  await setBackupMode(db, 'plain');
  const plain = await made(day(1), 'plain');
  const upload = holdUpload({ arrives: true });
  void copyToCloud(db, between);
  await upload.sending;
  cloud.target.delete.mockRejectedValueOnce(new CloudError('offline', 'no answer'));
  await setBackupMode(db, 'encrypted');
  await stopPlainCopy(db, between);
  expect(await getUnsettledFile(db)).toBe(plain);
  // As when the app is opened again.
  const encrypted = await made(day(2));
  await copyToCloud(db, between);
  expect([...cloud.files.keys()]).toEqual([encrypted]);
});

it('never rejects when this phone can’t read its own file', async () => {
  await made(day(1));
  phone.target.download.mockRejectedValueOnce(new Error('disk'));
  await copyToCloud(db, between);
  expect(await getCloudProblem(db)).toBe('failed');
});
