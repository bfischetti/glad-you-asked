/** @jest-environment node */
import { getItemAsync, setItemAsync } from 'expo-secure-store';

import { initDatabase } from '@/db';
import { addFriend, listFriends } from '@/db/friends';
import { exportNotebook, restoreNotebook, SCHEMA_VERSION } from '@/db/notebook';
import {
  getBackupMode,
  getLastBackupMode,
  getLastSnapshotAt,
  getSnapshotFailedAt,
  getUnfinishedPhrase,
  putRestoredBackups,
  setBackupMode,
  setUnfinishedPhrase,
} from '@/db/settings';
import { openTestDatabase } from '@/db/testing/node-sqlite';
import type { SqlDatabase } from '@/db/tx';
import { decodePayload } from '@/domain/notebookPayload';
import { deriveSnapshotKey, generateRecoveryPhrase } from '@/domain/recoveryPhrase';
import { decodeSnapshot, readSnapshotHeader } from '@/domain/snapshot';
import { nodeAes } from '@/domain/testing/nodeAes';
import { snapshotFileName, snapshotTimeFromName } from '@/domain/snapshotSchedule';

import {
  dropUnfinishedPhrase,
  hasRecoveryPhrase,
  getRecoveryPhrase,
  isPhraseInUse,
  onBackupsChanged,
  restoreSnapshot,
  startWithNewPhrase,
  takeAutomaticSnapshot,
  takePlainSnapshot,
  takeSnapshotToExport,
  turnOffBackups,
  turnOnEncryptedBackups,
  turnOnPlainBackups,
} from '../backups';
import type { BackupTarget } from '../target';

const mockSecrets = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'this device, unlocked',
  getItemAsync: jest.fn(async (name: string) => mockSecrets.get(name) ?? null),
  setItemAsync: jest.fn(async (name: string, value: string) => void mockSecrets.set(name, value)),
  deleteItemAsync: jest.fn(async (name: string) => void mockSecrets.delete(name)),
}));
jest.mock('../cloud', () => ({ offeredCloud: () => null }));
jest.mock('expo-crypto', () => ({
  ...jest.requireActual<object>('../testing/expoCryptoAes'),
  getRandomBytes: (length: number) => jest.requireActual('node:crypto').randomBytes(length),
}));
jest.mock('expo-application', () => ({ nativeApplicationVersion: '1.2.3' }));

function memoryTarget() {
  const files = new Map<string, Uint8Array>();
  const target: BackupTarget = {
    upload: jest.fn(async (name, file) => void files.set(name, file)),
    listBackups: async () =>
      [...files.keys()].map((name) => ({ name, createdAt: snapshotTimeFromName(name)! })),
    download: async (name) => files.get(name)!,
    delete: jest.fn(async (name) => void files.delete(name)),
  };
  return { target, files, names: () => [...files.keys()].sort() };
}

async function emptyNotebook() {
  const { db } = openTestDatabase();
  await initDatabase(db);
  return db;
}

const encryptedWith = (phrase: string) => ({ key: deriveSnapshotKey(phrase), aes: nodeAes });

const start = new Date('2026-12-23T10:00:00.500Z');
const minutes = (n: number) => new Date(start.getTime() + n * 60_000);
const nameAt = (n: number) => snapshotFileName(minutes(n));

beforeEach(() => {
  mockSecrets.clear();
  jest.useFakeTimers({ now: start, doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] });
});
afterEach(() => jest.useRealTimers());

describe('takePlainSnapshot', () => {
  it('stores the notebook, readable without a phrase, and remembers when', async () => {
    const db = await emptyNotebook();
    await addFriend(db, 'Martín', { now: () => start, newId: () => 'f-1' });
    const { target, files, names } = memoryTarget();
    await takePlainSnapshot(db, target);

    expect(names()).toEqual([nameAt(0)]);
    const { header, payload } = await decodeSnapshot(files.get(nameAt(0))!);
    expect(header).toEqual({
      mode: 'plain',
      createdAt: start,
      schemaVersion: SCHEMA_VERSION,
      appVersion: '1.2.3',
    });
    const other = await emptyNotebook();
    await restoreNotebook(other, decodePayload(payload, SCHEMA_VERSION));
    expect((await listFriends(other)).map(({ name }) => name)).toEqual(['Martín']);
    expect(await getLastSnapshotAt(db)).toEqual(start);
  });

  it("keeps this phone's backup settings out of it", async () => {
    const db = await emptyNotebook();
    const { target, files } = memoryTarget();
    await turnOnPlainBackups(db, target);
    jest.setSystemTime(minutes(1));
    await takePlainSnapshot(db, target);
    const { payload } = await decodeSnapshot(files.get(nameAt(1))!);
    expect(decodePayload(payload, SCHEMA_VERSION).tables.setting).toEqual([]);
  });

  it('keeps the newest 10', async () => {
    const db = await emptyNotebook();
    const { target, names } = memoryTarget();
    for (let n = 0; n < 12; n++) {
      jest.setSystemTime(minutes(n));
      await takePlainSnapshot(db, target);
    }
    expect(names()).toEqual(Array.from({ length: 10 }, (_, i) => nameAt(i + 2)));
  });

  it('keeps the new one when the others are dated in the future', async () => {
    const db = await emptyNotebook();
    const { target, names } = memoryTarget();
    for (let n = 100; n < 110; n++) await target.upload(nameAt(n), new Uint8Array());
    await takePlainSnapshot(db, target);
    expect(names()).toHaveLength(10);
    expect(names()).toContain(nameAt(0));
  });

  it('loses none of several taken in the same second', async () => {
    const db = await emptyNotebook();
    const { target, names } = memoryTarget();
    await Promise.all([1, 2, 3].map(() => takePlainSnapshot(db, target)));
    expect(names()).toHaveLength(3);
    expect(target.upload).toHaveBeenCalledTimes(3);
  });

  it('deletes nothing and remembers no time when it could not be stored', async () => {
    const db = await emptyNotebook();
    const { target, names } = memoryTarget();
    for (let n = -11; n < 0; n++) await target.upload(nameAt(n), new Uint8Array());
    jest.mocked(target.upload).mockRejectedValueOnce(new Error('full'));
    await expect(takePlainSnapshot(db, target)).rejects.toThrow('full');
    expect(names()).toHaveLength(11);
    expect(await getLastSnapshotAt(db)).toBeNull();
    // And the next one isn't held up.
    await takePlainSnapshot(db, target);
    expect(names()).toHaveLength(10);
  });

  it('has still succeeded when an old one could not be deleted, and goes on with the rest', async () => {
    const db = await emptyNotebook();
    const { target, names } = memoryTarget();
    for (let n = -12; n < 0; n++) await target.upload(nameAt(n), new Uint8Array());
    jest.mocked(target.delete).mockRejectedValueOnce(new Error('no'));
    await takePlainSnapshot(db, target);
    expect(names()).toHaveLength(11);
    expect(await getLastSnapshotAt(db)).toEqual(start);
  });
});

describe('turnOnPlainBackups', () => {
  it('is off until the owner turns it on, which takes a Snapshot at once', async () => {
    const db = await emptyNotebook();
    const { target, names } = memoryTarget();
    expect(await getBackupMode(db)).toBeNull();
    await turnOnPlainBackups(db, target);
    expect(await getBackupMode(db)).toBe('plain');
    expect(names()).toHaveLength(1);
  });

  it('tells open screens once it is on, until they stop listening', async () => {
    const db = await emptyNotebook();
    const modes: Promise<unknown>[] = [];
    const stop = onBackupsChanged(() => modes.push(getBackupMode(db)));
    await turnOnPlainBackups(db, memoryTarget().target);
    expect(await modes.at(-1)).toBe('plain');
    stop();
    const heard = modes.length;
    await takePlainSnapshot(db, memoryTarget().target);
    expect(modes).toHaveLength(heard);
  });

  it('stays off when the first Snapshot fails', async () => {
    const db = await emptyNotebook();
    const { target } = memoryTarget();
    jest.mocked(target.upload).mockRejectedValueOnce(new Error('full'));
    await expect(turnOnPlainBackups(db, target)).rejects.toThrow('full');
    expect(await getBackupMode(db)).toBeNull();
  });
});

describe('takeAutomaticSnapshot', () => {
  /** Backups turned on at `start`, with the Snapshot that takes. */
  async function backedUp() {
    const db = await emptyNotebook();
    const memory = memoryTarget();
    await turnOnPlainBackups(db, memory.target);
    const saveNoteAt = async (minute: number) => {
      jest.setSystemTime(minutes(minute));
      await takeAutomaticSnapshot(db, memory.target);
    };
    return { db, ...memory, saveNoteAt };
  }

  it('takes one when the last is an hour old, and none before', async () => {
    const { names, saveNoteAt } = await backedUp();
    await saveNoteAt(1);
    await saveNoteAt(59);
    expect(names()).toEqual([nameAt(0)]);
    await saveNoteAt(60);
    expect(names()).toEqual([nameAt(0), nameAt(60)]);
    await saveNoteAt(119);
    expect(names()).toHaveLength(2);
  });

  it('never takes one while backups are off', async () => {
    const db = await emptyNotebook();
    const { target } = memoryTarget();
    await takeAutomaticSnapshot(db, target);
    expect(target.upload).not.toHaveBeenCalled();
    expect(await getSnapshotFailedAt(db)).toBeNull();
  });

  it('writes nothing, and says it failed, in Encrypted mode without a phrase', async () => {
    const { db, names, saveNoteAt } = await backedUp();
    await setBackupMode(db, 'encrypted');
    await saveNoteAt(60);
    expect(names()).toHaveLength(1);
    expect(await getSnapshotFailedAt(db)).toEqual(minutes(60));
  });

  it('takes one for several Notes saved together', async () => {
    const { db, target, names } = await backedUp();
    jest.setSystemTime(minutes(60));
    await Promise.all([1, 2, 3].map(() => takeAutomaticSnapshot(db, target)));
    expect(names()).toHaveLength(2);
  });

  it('remembers when it failed without rejecting, tries at the next Note, and then forgets', async () => {
    const { db, target, names, saveNoteAt } = await backedUp();
    const heard = jest.fn();
    const stop = onBackupsChanged(heard);
    jest.mocked(target.upload).mockRejectedValueOnce(new Error('full'));
    await saveNoteAt(60);
    expect(await getSnapshotFailedAt(db)).toEqual(minutes(60));
    expect(await getLastSnapshotAt(db)).toEqual(start);
    expect(heard).toHaveBeenCalledTimes(1);
    await saveNoteAt(61);
    expect(names()).toEqual([nameAt(0), nameAt(61)]);
    expect(await getSnapshotFailedAt(db)).toBeNull();
    stop();
  });

  it('keeps the newest 10', async () => {
    const { names, saveNoteAt } = await backedUp();
    for (let hour = 1; hour <= 11; hour++) await saveNoteAt(hour * 60);
    expect(names()).toEqual(Array.from({ length: 10 }, (_, i) => nameAt((i + 2) * 60)));
  });
});

describe('startWithNewPhrase', () => {
  const phraseFrom = (byte: number) =>
    generateRecoveryPhrase((length) => new Uint8Array(length).fill(byte));
  const first = phraseFrom(1);
  const second = phraseFrom(2);

  it('turns on Encrypted backups, which only this phrase opens', async () => {
    const db = await emptyNotebook();
    await addFriend(db, 'Martín', { now: () => start, newId: () => 'f-1' });
    const { target, files, names } = memoryTarget();
    await startWithNewPhrase(db, target, first);

    expect(await getBackupMode(db)).toBe('encrypted');
    expect(await getRecoveryPhrase(db)).toBe(first);
    expect(await getLastSnapshotAt(db)).toEqual(start);
    expect(await getUnfinishedPhrase(db)).toBeNull();
    expect(names()).toHaveLength(1);
    const file = files.get(nameAt(0))!;
    expect(readSnapshotHeader(file).mode).toBe('encrypted');
    expect(Buffer.from(file).includes('Martín')).toBe(false);
    await expect(decodeSnapshot(file, encryptedWith(second))).rejects.toThrow(
      'WrongPhraseOrCorrupt',
    );
    const { payload } = await decodeSnapshot(file, encryptedWith(first));
    expect(decodePayload(payload, SCHEMA_VERSION).tables.friend).toHaveLength(1);
  });

  it('keeps the phrase on this phone only', async () => {
    await startWithNewPhrase(await emptyNotebook(), memoryTarget().target, first);
    expect(setItemAsync).toHaveBeenLastCalledWith(expect.any(String), first, {
      keychainAccessible: 'this device, unlocked',
    });
  });

  it.each(['the phrase could not be stored', 'the Snapshot could not be stored'])(
    'stays off and keeps no phrase when %s, and can try the same one again',
    async (problem) => {
      const db = await emptyNotebook();
      const { target, names } = memoryTarget();
      if (problem.startsWith('the phrase')) {
        jest.mocked(setItemAsync).mockRejectedValueOnce(new Error('no'));
      } else {
        jest.mocked(target.upload).mockRejectedValueOnce(new Error('full'));
      }
      await expect(startWithNewPhrase(db, target, first)).rejects.toThrow();
      expect(await getBackupMode(db)).toBeNull();
      expect(mockSecrets.size).toBe(0);
      expect(names()).toEqual([]);
      expect(await getUnfinishedPhrase(db)).toBeNull();
      await startWithNewPhrase(db, target, first);
      expect(await getRecoveryPhrase(db)).toBe(first);
    },
  );

  it('keeps the phrase in use, and its Snapshots, when a new one fails', async () => {
    const db = await emptyNotebook();
    const { target, names } = memoryTarget();
    await startWithNewPhrase(db, target, first);
    jest.setSystemTime(minutes(5));
    jest.mocked(target.upload).mockRejectedValueOnce(new Error('full'));
    await expect(startWithNewPhrase(db, target, second)).rejects.toThrow('full');
    expect(await getRecoveryPhrase(db)).toBe(first);
    expect(names()).toEqual([nameAt(0)]);
  });

  it('replaces the phrase in use, and forgets it', async () => {
    const db = await emptyNotebook();
    const { target } = memoryTarget();
    await startWithNewPhrase(db, target, first);
    jest.setSystemTime(minutes(5));
    await startWithNewPhrase(db, target, second);
    expect(await getRecoveryPhrase(db)).toBe(second);
    expect([...mockSecrets.values()]).toEqual([second]);
  });

  it('drops the phrase and its Snapshot at the next launch if the app was killed', async () => {
    const db = await emptyNotebook();
    const { target, names } = memoryTarget();
    await turnOnPlainBackups(db, target);
    // What a kill after storing the Snapshot, and before the phrase counts, leaves behind.
    mockSecrets.set('recovery_phrase_a', first);
    await target.upload(nameAt(5), new Uint8Array());
    await setUnfinishedPhrase(db, { slot: 'a', snapshotName: nameAt(5) });

    expect(await getRecoveryPhrase(db)).toBeNull();
    await dropUnfinishedPhrase(db, target);
    expect(mockSecrets.size).toBe(0);
    expect(names()).toEqual([nameAt(0)]);
    expect(await getBackupMode(db)).toBe('plain');
    expect(await getUnfinishedPhrase(db)).toBeNull();
  });

  it('drops nothing at launch once the phrase counts', async () => {
    const db = await emptyNotebook();
    const { target, names } = memoryTarget();
    await startWithNewPhrase(db, target, first);
    await dropUnfinishedPhrase(db, target);
    expect(await getRecoveryPhrase(db)).toBe(first);
    expect(names()).toHaveLength(1);
  });

  it('encrypts the automatic ones, and those after turning on again, with the same phrase', async () => {
    const db = await emptyNotebook();
    const { target, files } = memoryTarget();
    await startWithNewPhrase(db, target, first);
    jest.setSystemTime(minutes(60));
    await takeAutomaticSnapshot(db, target);
    jest.setSystemTime(minutes(61));
    await turnOnEncryptedBackups(db, target);
    for (const minute of [60, 61]) {
      const { header } = await decodeSnapshot(files.get(nameAt(minute))!, encryptedWith(first));
      expect(header.mode).toBe('encrypted');
    }
  });
});

it('goes on in format version 2, with the phrase and settings as they were, after an update', async () => {
  const phrase = generateRecoveryPhrase((length) => new Uint8Array(length).fill(1));
  const db = await emptyNotebook();
  const { target, files } = memoryTarget();
  await startWithNewPhrase(db, target, phrase);
  // As the version before left it: only the file differs.
  files.get(nameAt(0))![7] = 1;
  const before = Buffer.from(files.get(nameAt(0))!);
  jest.mocked(setItemAsync).mockClear();

  jest.setSystemTime(minutes(60));
  await takeAutomaticSnapshot(db, target);
  const file = files.get(nameAt(60))!;
  expect(file[7]).toBe(2);
  expect((await decodeSnapshot(file, encryptedWith(phrase))).header.mode).toBe('encrypted');
  expect(Buffer.from(files.get(nameAt(0))!)).toEqual(before);
  expect(await getRecoveryPhrase(db)).toBe(phrase);
  expect(setItemAsync).not.toHaveBeenCalled();
  expect(await getBackupMode(db)).toBe('encrypted');
});

describe('switching mode and turning off', () => {
  const phrase = generateRecoveryPhrase((length) => new Uint8Array(length).fill(1));

  it('writes new Snapshots in the new mode and leaves the old ones as they were', async () => {
    const db = await emptyNotebook();
    const { target, files } = memoryTarget();
    await turnOnPlainBackups(db, target);
    const before = Buffer.from(files.get(nameAt(0))!);
    jest.setSystemTime(minutes(5));
    await startWithNewPhrase(db, target, phrase);
    jest.setSystemTime(minutes(10));
    await turnOnPlainBackups(db, target);

    expect(Buffer.from(files.get(nameAt(0))!)).toEqual(before);
    const modes = [0, 5, 10].map((minute) => readSnapshotHeader(files.get(nameAt(minute))!).mode);
    expect(modes).toEqual(['plain', 'encrypted', 'plain']);
    // Still needed for the encrypted one.
    expect(await getRecoveryPhrase(db)).toBe(phrase);
  });

  it('keeps the old mode when the first Snapshot in the new one fails', async () => {
    const db = await emptyNotebook();
    const { target } = memoryTarget();
    await startWithNewPhrase(db, target, phrase);
    jest.mocked(target.upload).mockRejectedValueOnce(new Error('full'));
    await expect(turnOnPlainBackups(db, target)).rejects.toThrow('full');
    expect(await getBackupMode(db)).toBe('encrypted');
  });

  it('stops automatic ones when turned off, keeping the phrase and the Snapshots', async () => {
    const db = await emptyNotebook();
    const { target, files, names } = memoryTarget();
    await startWithNewPhrase(db, target, phrase);
    expect(await getLastBackupMode(db)).toBeNull();
    const listener = jest.fn();
    const stop = onBackupsChanged(listener);
    await turnOffBackups(db, target);
    stop();
    expect(listener).toHaveBeenCalledTimes(1);
    jest.setSystemTime(minutes(120));
    await takeAutomaticSnapshot(db, target);
    expect(names()).toEqual([nameAt(0)]);
    expect(await getBackupMode(db)).toBeNull();
    expect(await getLastBackupMode(db)).toBe('encrypted');
    expect(await hasRecoveryPhrase(db)).toBe(true);

    await turnOnEncryptedBackups(db, target);
    expect(names()).toEqual([nameAt(0), nameAt(120)]);
    await decodeSnapshot(files.get(nameAt(120))!, encryptedWith(phrase));
  });

  it('stays off when turned off while a switch is still going on', async () => {
    const db = await emptyNotebook();
    const { target } = memoryTarget();
    await startWithNewPhrase(db, target, phrase);
    const switching = turnOnPlainBackups(db, target);
    await turnOffBackups(db, target);
    await switching;
    expect(await getBackupMode(db)).toBeNull();
  });

  it('counts a phrase that cannot be read as none', async () => {
    const db = await emptyNotebook();
    expect(await hasRecoveryPhrase(db)).toBe(false);
    await startWithNewPhrase(db, memoryTarget().target, phrase);
    jest.mocked(getItemAsync).mockRejectedValueOnce(new Error('keychain'));
    expect(await hasRecoveryPhrase(db)).toBe(false);
  });
});

describe('takeSnapshotToExport', () => {
  it('takes one in the current mode even right after the last, and it counts like any other', async () => {
    const db = await emptyNotebook();
    const { target, files, names } = memoryTarget();
    await turnOnPlainBackups(db, target);
    jest.setSystemTime(minutes(1));
    expect(await takeSnapshotToExport(db, target)).toBe(nameAt(1));
    expect(names()).toEqual([nameAt(0), nameAt(1)]);
    expect(await getLastSnapshotAt(db)).toEqual(minutes(1));

    const phrase = generateRecoveryPhrase((length) => new Uint8Array(length).fill(1));
    await startWithNewPhrase(db, target, phrase);
    jest.setSystemTime(minutes(2));
    const name = await takeSnapshotToExport(db, target);
    expect(readSnapshotHeader(files.get(name)!).mode).toBe('encrypted');
    await decodeSnapshot(files.get(name)!, encryptedWith(phrase));
  });

  it('takes none while backups are off', async () => {
    const { target, names } = memoryTarget();
    await expect(takeSnapshotToExport(await emptyNotebook(), target)).rejects.toThrow('off');
    expect(names()).toEqual([]);
  });
});

describe('restoreSnapshot', () => {
  const phraseFrom = (byte: number) =>
    generateRecoveryPhrase((length) => new Uint8Array(length).fill(byte));
  const mine = phraseFrom(1);
  const typed = phraseFrom(2);
  const friends = async (db: SqlDatabase) => (await listFriends(db)).map(({ name }) => name);

  /** A notebook with Lucía to restore over one with Martín, whose backups are as `backups` left them. */
  async function twoNotebooks(backups: (db: SqlDatabase, target: BackupTarget) => Promise<void>) {
    const other = await emptyNotebook();
    await addFriend(other, 'Lucía', { now: () => start, newId: () => 'f-2' });
    const payload = await exportNotebook(other);
    const db = await emptyNotebook();
    await addFriend(db, 'Martín', { now: () => start, newId: () => 'f-1' });
    const phone = memoryTarget();
    await backups(db, phone.target);
    jest.setSystemTime(minutes(5));
    return { db, payload, ...phone };
  }

  it('replaces the notebook and turns on backups in its mode, with a first one', async () => {
    const { db, payload, target, files } = await twoNotebooks((notebook, phone) =>
      startWithNewPhrase(notebook, phone, mine),
    );
    expect(await restoreSnapshot(db, target, { payload, phrase: null })).toBe(true);
    expect(await friends(db)).toEqual(['Lucía']);
    expect(await getBackupMode(db)).toBe('plain');
    expect(await getLastSnapshotAt(db)).toEqual(minutes(5));
    const { header, payload: stored } = await decodeSnapshot(files.get(nameAt(5))!);
    expect(header.mode).toBe('plain');
    expect(decodePayload(stored, SCHEMA_VERSION).tables.friend).toHaveLength(1);
    // Older encrypted ones still need it.
    expect(await getRecoveryPhrase(db)).toBe(mine);
  });

  it('uses the typed phrase from then on, and forgets the one before', async () => {
    const { db, payload, target, files } = await twoNotebooks((notebook, phone) =>
      startWithNewPhrase(notebook, phone, mine),
    );
    expect(await restoreSnapshot(db, target, { payload, phrase: typed })).toBe(true);
    expect(await getBackupMode(db)).toBe('encrypted');
    expect(await isPhraseInUse(db, typed)).toBe(true);
    expect([...mockSecrets.values()]).toEqual([typed]);
    expect(await getUnfinishedPhrase(db)).toBeNull();
    await decodeSnapshot(files.get(nameAt(5))!, encryptedWith(typed));
  });

  it('keeps the stored phrase when it is the one typed', async () => {
    const { db, payload, target } = await twoNotebooks((notebook, phone) =>
      startWithNewPhrase(notebook, phone, mine),
    );
    jest.mocked(setItemAsync).mockClear();
    await restoreSnapshot(db, target, { payload, phrase: mine });
    expect(setItemAsync).not.toHaveBeenCalled();
    expect(await getRecoveryPhrase(db)).toBe(mine);
  });

  it.each(['the phrase cannot be stored', 'the notebook cannot be replaced'])(
    'changes nothing when %s',
    async (problem) => {
      const { db, payload, target, names } = await twoNotebooks((notebook, phone) =>
        startWithNewPhrase(notebook, phone, mine),
      );
      const broken = {
        ...payload,
        tables: { ...payload.tables, friend: [...payload.tables.friend, { id: 'f-3' }] },
      };
      const cannotStore = problem.startsWith('the phrase');
      if (cannotStore) jest.mocked(setItemAsync).mockRejectedValueOnce(new Error('keychain'));
      await expect(
        restoreSnapshot(db, target, { payload: cannotStore ? payload : broken, phrase: typed }),
      ).rejects.toThrow();
      expect(await friends(db)).toEqual(['Martín']);
      expect(await getBackupMode(db)).toBe('encrypted');
      expect(await getRecoveryPhrase(db)).toBe(mine);
      expect([...mockSecrets.values()]).toEqual([mine]);
      expect(await getUnfinishedPhrase(db)).toBeNull();
      expect(names()).toEqual([nameAt(0)]);
    },
  );

  it('stays restored with backups off when only the first one fails', async () => {
    const { db, payload, target } = await twoNotebooks(turnOnPlainBackups);
    jest.mocked(target.upload).mockRejectedValueOnce(new Error('full'));
    const listener = jest.fn();
    const stop = onBackupsChanged(listener);
    expect(await restoreSnapshot(db, target, { payload, phrase: typed })).toBe(false);
    stop();
    expect(listener).toHaveBeenCalled();
    expect(await friends(db)).toEqual(['Lucía']);
    expect(await getBackupMode(db)).toBeNull();
    expect(await getLastBackupMode(db)).toBe('encrypted');
    // It opens the backup the owner has.
    expect(await getRecoveryPhrase(db)).toBe(typed);
  });

  it('makes the first backup after the next Note if the app was killed before it', async () => {
    // Less than an hour old, but of the notebook that was replaced.
    const { db, payload, target, names } = await twoNotebooks(turnOnPlainBackups);
    // As far as `restoreSnapshot` gets.
    await restoreNotebook(db, payload, (tx) =>
      putRestoredBackups(tx, { mode: 'plain', slot: null, place: null }),
    );
    expect(await getBackupMode(db)).toBe('plain');
    await takeAutomaticSnapshot(db, target);
    expect(names()).toEqual([nameAt(0), nameAt(5)]);
  });

  it('does not reject once the notebook is restored, whatever else fails', async () => {
    const { db, payload, target } = await twoNotebooks(turnOnPlainBackups);
    jest.mocked(target.upload).mockImplementationOnce(async () => {
      jest.spyOn(db, 'withTransactionAsync').mockRejectedValue(new Error('disk'));
      throw new Error('disk');
    });
    expect(await restoreSnapshot(db, target, { payload, phrase: null })).toBe(false);
    expect(await friends(db)).toEqual(['Lucía']);
  });

  it('drops the typed phrase at the next launch if the app was killed before restoring', async () => {
    const { db, target, names } = await twoNotebooks((notebook, phone) =>
      startWithNewPhrase(notebook, phone, mine),
    );
    mockSecrets.set('recovery_phrase_b', typed);
    await setUnfinishedPhrase(db, { slot: 'b', snapshotName: null });
    await dropUnfinishedPhrase(db, target);
    expect([...mockSecrets.values()]).toEqual([mine]);
    expect(names()).toEqual([nameAt(0)]);
  });
});
