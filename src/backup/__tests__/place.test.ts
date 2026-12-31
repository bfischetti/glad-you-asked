/** @jest-environment node */
import { AppState } from 'react-native';

import { initDatabase } from '@/db';
import {
  getArrivedCopy,
  getBackupPlace,
  getCloudAccount,
  getCloudProblem,
  getUnsettledFile,
  getWaitingCopy,
  setBackupPlace,
  setUnsettledFile,
} from '@/db/cloudBackup';
import { addFriend } from '@/db/friends';
import { exportNotebook } from '@/db/notebook';
import { getSnapshotFailedAt } from '@/db/settings';
import { openTestDatabase } from '@/db/testing/node-sqlite';
import type { SqlDatabase } from '@/db/tx';
import { generateRecoveryPhrase } from '@/domain/recoveryPhrase';
import {
  cloudFileName,
  readCloudFileName,
  snapshotFileName,
  snapshotTimeFromName,
} from '@/domain/snapshotSchedule';

import {
  restoreSnapshot,
  saveToCloudToo,
  startWithNewPhrase,
  takeSnapshotToExport,
  turnOffBackups,
  turnOnEncryptedBackups,
  turnOnPlainBackups,
} from '../backups';
import { offeredCloud, type Cloud } from '../cloud';
import { copyToCloud } from '../cloudCopy';
import { CloudError } from '../cloudError';
import { fakeICloud } from '../icloud/fakeICloud';
import { icloudBackupTarget } from '../icloud/icloudBackupTarget';
import { connectCloud, saveToPhoneOnly, signOutIfUnused, startCopying } from '../place';
import type { BackupTarget } from '../target';

const mockListen = jest.fn((_event: string, _listener: (state: string) => void) => ({
  remove: jest.fn(),
}));
jest.mock('react-native', () => ({
  AppState: {
    currentState: 'active',
    addEventListener: (event: string, listener: (state: string) => void) =>
      mockListen(event, listener),
  },
}));
jest.mock('../cloud', () => ({ offeredCloud: jest.fn() }));
const mockSecrets = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (name: string) => mockSecrets.get(name) ?? null,
  setItemAsync: async (name: string, value: string) => void mockSecrets.set(name, value),
  deleteItemAsync: async (name: string) => void mockSecrets.delete(name),
}));
jest.mock('expo-crypto', () => ({
  ...jest.requireActual<object>('@/backup/testing/expoCryptoAes'),
  getRandomBytes: (length: number) => jest.requireActual('node:crypto').randomBytes(length),
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));
jest.mock('expo-application', () => ({ nativeApplicationVersion: '1.0.0' }));

function memory() {
  const files = new Map<string, Uint8Array>();
  const target = {
    upload: jest.fn(async (name: string, file: Uint8Array) => void files.set(name, file)),
    listBackups: jest.fn(async () =>
      [...files.keys()].map((name) => ({ name, createdAt: snapshotTimeFromName(name)! })),
    ),
    download: jest.fn(async (name: string) => files.get(name)!),
    delete: jest.fn(async (name: string) => void files.delete(name)),
  } satisfies BackupTarget;
  return { files, target };
}

let db: SqlDatabase;
let phone: ReturnType<typeof memory>;
let drive: ReturnType<typeof memory>;
const connect = jest.fn<ReturnType<Cloud['connect']>, []>();
const disconnect = jest.fn(async () => {});
const phrase = generateRecoveryPhrase((length) => new Uint8Array(length).fill(1));
/** The modes of what is in the cloud, oldest first. */
const inCloud = () => [...drive.files.keys()].map((name) => readCloudFileName(name)!.mode);
/** Waits for the copies going on. Also tries once more, so a failure has to last. */
const settled = () => copyToCloud(db, phone.target);

beforeEach(async () => {
  jest.clearAllMocks();
  mockSecrets.clear();
  db = openTestDatabase().db;
  await initDatabase(db);
  phone = memory();
  drive = memory();
  connect.mockResolvedValue({ result: 'connected', email: 'ana@example.com' });
  jest.mocked(offeredCloud).mockReturnValue({
    place: 'google',
    target: drive.target,
    sendsLater: false,
    isUsable: async () => true,
    connect,
    disconnect,
  });
});

const works = () =>
  drive.target.upload.mockImplementation(async (name, file) => void drive.files.set(name, file));

async function savingToCloud() {
  await connectCloud(db);
  await saveToCloudToo(db, phone.target);
}

describe('choosing the cloud', () => {
  it('sends nothing made before, and a fresh backup in the current mode', async () => {
    await turnOnPlainBackups(db, phone.target);
    await settled();
    expect(drive.files.size).toBe(0);
    await savingToCloud();
    await settled();
    expect(phone.files.size).toBe(2);
    expect(inCloud()).toEqual(['plain']);
  });

  it('sends the first backup when it was chosen before backups are on', async () => {
    await savingToCloud();
    expect(phone.files.size).toBe(0);
    await startWithNewPhrase(db, phone.target, phrase);
    await settled();
    expect(inCloud()).toEqual(['encrypted']);
  });

  it('stands even if the backup or its copy fails', async () => {
    await turnOnPlainBackups(db, phone.target);
    phone.target.upload.mockRejectedValueOnce(new Error('disk'));
    await savingToCloud();
    expect(await getBackupPlace(db)).toBe('cloud');
    expect(await getSnapshotFailedAt(db)).not.toBeNull();
    drive.target.upload.mockRejectedValueOnce(new CloudError('full', 'no room'));
    await takeSnapshotToExport(db, phone.target);
    await settled();
    expect(await getArrivedCopy(db)).not.toBeNull();
  });

  it.each(['cancelled', 'notAllowed'] as const)(
    'changes nothing when sign-in is %s',
    async (result) => {
      connect.mockResolvedValue({ result });
      expect(await connectCloud(db)).toBe(result);
      expect(await getCloudAccount(db)).toBeNull();
      expect(await getBackupPlace(db)).toBeNull();
    },
  );
});

describe('switching mode', () => {
  beforeEach(async () => {
    await startWithNewPhrase(db, phone.target, phrase);
    await savingToCloud();
    await settled();
    drive.files.clear();
  });

  it('sends the first Not encrypted one after switching to that', async () => {
    await turnOnPlainBackups(db, phone.target);
    await settled();
    expect(inCloud()).toEqual(['plain']);
  });

  it('never sends a Not encrypted one that waited after switching back', async () => {
    drive.target.upload.mockRejectedValue(new CloudError('offline', 'no answer'));
    await turnOnPlainBackups(db, phone.target);
    await settled();
    expect(await getWaitingCopy(db)).toMatchObject({ mode: 'plain' });
    works();
    await turnOnEncryptedBackups(db, phone.target);
    await settled();
    expect(inCloud()).toEqual(['encrypted']);
  });
});

describe('this phone only', () => {
  it('signs out, keeps what has arrived, and stops copying', async () => {
    await turnOnPlainBackups(db, phone.target);
    await savingToCloud();
    await settled();
    expect(await saveToPhoneOnly(db, phone.target)).toBe(true);
    expect(disconnect).toHaveBeenCalledTimes(1);
    expect(await getCloudAccount(db)).toBeNull();
    await takeSnapshotToExport(db, phone.target);
    await settled();
    expect(drive.files.size).toBe(1);
  });

  it('takes back a copy on its way before it signs out', async () => {
    await turnOnPlainBackups(db, phone.target);
    const order: string[] = [];
    drive.target.upload.mockImplementationOnce(
      (name, file, ...[signal]: [AbortSignal?]) =>
        new Promise((_, reject) => {
          signal!.addEventListener('abort', () => {
            drive.files.set(name, file);
            reject(new CloudError('offline', 'stopped'));
          });
        }),
    );
    drive.target.delete.mockImplementation(async (name) => {
      order.push('delete');
      drive.files.delete(name);
    });
    disconnect.mockImplementationOnce(async () => void order.push('sign out'));
    await savingToCloud();
    while ((await getUnsettledFile(db)) === null) await new Promise((next) => setTimeout(next, 0));
    expect(await saveToPhoneOnly(db, phone.target)).toBe(false);
    expect(order).toEqual(['delete', 'sign out']);
    expect(drive.files.size).toBe(0);
  });

  it('copies nothing more once backups are off, and stays signed in', async () => {
    await turnOnPlainBackups(db, phone.target);
    drive.target.upload.mockRejectedValue(new CloudError('offline', 'no answer'));
    await savingToCloud();
    await settled();
    expect(await getWaitingCopy(db)).not.toBeNull();
    works();
    await turnOffBackups(db, phone.target);
    await settled();
    expect(drive.files.size).toBe(0);
    expect(await getCloudAccount(db)).toBe('ana@example.com');
  });
});

describe('accounts', () => {
  it('forgets what arrived when another one is used', async () => {
    await turnOnPlainBackups(db, phone.target);
    await savingToCloud();
    await settled();
    connect.mockResolvedValue({ result: 'connected', email: 'other@example.com' });
    drive.files.clear();
    await connectCloud(db);
    expect(await getArrivedCopy(db)).toBeNull();
  });

  it('finds what this phone has there after signing in again', async () => {
    await turnOnPlainBackups(db, phone.target);
    await savingToCloud();
    await settled();
    const arrived = await getArrivedCopy(db);
    await saveToPhoneOnly(db, phone.target);
    const newer = snapshotFileName(new Date(Date.now() + 86_400_000));
    drive.files.set(cloudFileName(newer, 'bbbbbbbb', 'encrypted'), new Uint8Array());
    await connectCloud(db);
    expect(arrived).not.toBeNull();
    // Not the newer one, which another phone made.
    expect(await getArrivedCopy(db)).toEqual(arrived);
  });

  it('takes a file back only from the account it went to', async () => {
    await turnOnPlainBackups(db, phone.target);
    await connectCloud(db);
    const stray = cloudFileName(snapshotFileName(new Date()), 'aaaaaaaa', 'plain');
    drive.files.set(stray, new Uint8Array());
    await setUnsettledFile(db, stray);
    await setBackupPlace(db, 'cloud');
    connect.mockResolvedValue({ result: 'connected', email: 'other@example.com' });
    await connectCloud(db);
    await settled();
    expect(drive.target.delete).not.toHaveBeenCalled();
    connect.mockResolvedValue({ result: 'connected', email: 'ana@example.com' });
    await connectCloud(db);
    await settled();
    expect(drive.target.delete).toHaveBeenCalledWith(stray);
    // Only something that recognises the account is kept, not the address.
    await saveToPhoneOnly(db, phone.target);
    const stored = await db.getAllAsync<{ value: string }>('SELECT value FROM setting', []);
    expect(JSON.stringify(stored)).not.toContain('@');
  });

  it('claims nothing if it cannot look, or for one still to be taken back', async () => {
    await turnOnPlainBackups(db, phone.target);
    await savingToCloud();
    await settled();
    await saveToPhoneOnly(db, phone.target);
    drive.target.listBackups.mockRejectedValueOnce(new CloudError('offline', 'x'));
    expect(await connectCloud(db)).toBe('connected');
    expect(await getArrivedCopy(db)).toBeNull();
    await setUnsettledFile(db, [...drive.files.keys()][0]!);
    await connectCloud(db);
    expect(await getArrivedCopy(db)).toBeNull();
  });

  it('signs out after only looking, but not from one that is used', async () => {
    await connectCloud(db);
    await signOutIfUnused(db, phone.target);
    expect(await getCloudAccount(db)).toBeNull();
    await savingToCloud();
    await signOutIfUnused(db, phone.target);
    expect(await getCloudAccount(db)).toBe('ana@example.com');
  });
});

describe('restoring', () => {
  it.each([
    ['cloud', 1],
    ['phone', 0],
    [null, 0],
  ] as const)('with %s as the place puts %i in the cloud', async (place, count) => {
    await addFriend(db, 'Ana');
    const payload = await exportNotebook(db);
    await connectCloud(db);
    expect(await restoreSnapshot(db, phone.target, { payload, phrase: null, place })).toBe(true);
    await settled();
    expect(drive.files.size).toBe(count);
    expect(await getBackupPlace(db)).toBe(place);
  });

  it('changes nothing about the place if it fails', async () => {
    await setBackupPlace(db, 'cloud');
    const payload = { ...(await exportNotebook(db)), tables: { friend: [{ nonsense: 1 }] } };
    await expect(
      restoreSnapshot(db, phone.target, {
        payload: payload as unknown as Awaited<ReturnType<typeof exportNotebook>>,
        phrase: null,
        place: 'phone',
      }),
    ).rejects.toThrow();
    expect(await getBackupPlace(db)).toBe('cloud');
  });
});

describe('while the app is open', () => {
  const flush = async () => {
    for (let i = 0; i < 200; i++) await Promise.resolve();
  };
  beforeEach(() => void jest.useFakeTimers());
  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    Object.assign(AppState, { currentState: 'active' });
  });

  async function waiting(problem: 'offline' | 'full') {
    await turnOnPlainBackups(db, phone.target);
    drive.target.upload.mockRejectedValue(new CloudError(problem, 'x'));
    await savingToCloud();
    await settled();
    expect(await getCloudProblem(db)).toBe(problem);
  }

  it('copies when it opens, and when it comes back', async () => {
    await waiting('full');
    const before = drive.target.upload.mock.calls.length;
    startCopying(db, phone.target);
    await flush();
    expect(drive.target.upload).toHaveBeenCalledTimes(before + 1);
    works();
    mockListen.mock.lastCall![1]('active');
    await flush();
    expect(drive.files.size).toBe(1);
  });

  it('tries again every minute only without a connection, and only while open', async () => {
    await waiting('offline');
    drive.target.upload.mockRejectedValue(new CloudError('offline', 'x'));
    startCopying(db, phone.target);
    await flush();
    const tries = () => drive.target.upload.mock.calls.length;
    const before = tries();
    Object.assign(AppState, { currentState: 'background' });
    await jest.advanceTimersByTimeAsync(60_000);
    expect(tries()).toBe(before);
    Object.assign(AppState, { currentState: 'active' });
    drive.target.upload.mockRejectedValue(new CloudError('full', 'x'));
    await jest.advanceTimersByTimeAsync(60_000);
    expect(tries()).toBe(before + 1);
    await jest.advanceTimersByTimeAsync(180_000);
    expect(tries()).toBe(before + 1);
  });

  it('does nothing in a build without a cloud', async () => {
    jest.mocked(offeredCloud).mockReturnValue(null);
    startCopying(db, phone.target);
    expect(mockListen).not.toHaveBeenCalled();
    expect(jest.getTimerCount()).toBe(0);
  });
});

describe('iCloud, which sends a file later by itself', () => {
  let fake: ReturnType<typeof fakeICloud>;
  const flush = () => jest.advanceTimersByTimeAsync(0);
  const names = () => [...fake.files.keys()];
  const waiting = async () => (await getWaitingCopy(db)) !== null;

  beforeEach(() => {
    jest.useFakeTimers();
    fake = fakeICloud();
    connect.mockResolvedValue({ result: 'connected', email: null });
    jest.mocked(offeredCloud).mockReturnValue({
      place: 'icloud',
      target: icloudBackupTarget(fake.icloud),
      sendsLater: true,
      isUsable: async () => fake.available,
      connect,
      disconnect,
    });
  });
  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  /** Chosen, with a copy that iOS hasn't sent within a minute. */
  async function unsent(mode: 'plain' | 'encrypted' = 'plain') {
    if (mode === 'plain') await turnOnPlainBackups(db, phone.target);
    else await startWithNewPhrase(db, phone.target, phrase);
    await savingToCloud();
    await jest.advanceTimersByTimeAsync(62_000);
    expect(await getArrivedCopy(db)).toBeNull();
    expect(names()).toHaveLength(1);
  }

  it('keeps a copy that is still being sent, and notices when it has arrived', async () => {
    await unsent();
    await settled();
    expect(fake.writes).toBe(1);
    expect(await waiting()).toBe(true);
    fake.send();
    await settled();
    expect(fake.writes).toBe(1);
    expect(await getArrivedCopy(db)).toMatchObject({ mode: 'plain' });
    expect(await waiting()).toBe(false);
  });

  it('replaces one that was never sent when there is a newer one', async () => {
    await unsent();
    const [old] = names();
    await jest.advanceTimersByTimeAsync(5000);
    await takeSnapshotToExport(db, phone.target);
    await flush();
    expect(names()).toHaveLength(1);
    expect(names()).not.toContain(old);
  });

  it.each([
    ['Encrypted', () => startWithNewPhrase(db, phone.target, phrase), 'encrypted'],
    ['this phone only', () => saveToPhoneOnly(db, phone.target), undefined],
  ] as const)('takes an unsent Not encrypted one back for %s', async (_, change, left) => {
    await unsent();
    await jest.advanceTimersByTimeAsync(5000);
    await change();
    await flush();
    expect(names().map((name) => readCloudFileName(name)!.mode)).toEqual(left ? [left] : []);
  });

  it('goes on after a delete without an answer, and takes the file back later', async () => {
    await unsent();
    const stuck = jest.spyOn(fake.icloud, 'delete').mockReturnValue(new Promise(() => {}));
    await jest.advanceTimersByTimeAsync(5000);
    await startWithNewPhrase(db, phone.target, phrase);
    await jest.advanceTimersByTimeAsync(60_000);
    // Nothing goes before the Not encrypted one is gone.
    expect(names().map((name) => readCloudFileName(name)!.mode)).toEqual(['plain']);
    stuck.mockRestore();
    void copyToCloud(db, phone.target);
    await flush();
    expect(names().map((name) => readCloudFileName(name)!.mode)).toEqual(['encrypted']);
  });

  it('goes by what is in iCloud when the app opens: it may be emptied, or another account', async () => {
    await unsent();
    fake.send();
    await settled();
    expect(await getArrivedCopy(db)).not.toBeNull();
    fake.files.clear();
    startCopying(db, phone.target);
    await flush();
    expect(await getArrivedCopy(db)).toBeNull();
  });

  it('does not count one that is only in the folder on this phone', async () => {
    await unsent();
    await setUnsettledFile(db, null);
    await connectCloud(db);
    expect(await getArrivedCopy(db)).toBeNull();
    fake.send();
    await connectCloud(db);
    expect(await getArrivedCopy(db)).not.toBeNull();
  });
});
