/** @jest-environment node */
import { initDatabase } from '@/db';
import { addFriend, listFriends } from '@/db/friends';
import { restoreNotebook, SCHEMA_VERSION } from '@/db/notebook';
import {
  getBackupMode,
  getLastSnapshotAt,
  getSnapshotFailedAt,
  setBackupMode,
} from '@/db/settings';
import { openTestDatabase } from '@/db/testing/node-sqlite';
import { decodePayload } from '@/domain/notebookPayload';
import { decodeSnapshot } from '@/domain/snapshot';
import { snapshotFileName, snapshotTimeFromName } from '@/domain/snapshotSchedule';

import {
  onBackupsChanged,
  takeAutomaticSnapshot,
  takeSnapshot,
  turnOnPlainBackups,
} from '../backups';
import type { BackupTarget } from '../target';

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

const start = new Date('2026-12-23T10:00:00.500Z');
const minutes = (n: number) => new Date(start.getTime() + n * 60_000);
const nameAt = (n: number) => snapshotFileName(minutes(n));

beforeEach(() => {
  jest.useFakeTimers({ now: start, doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] });
});
afterEach(() => jest.useRealTimers());

describe('takeSnapshot', () => {
  it('stores the notebook, readable without a phrase, and remembers when', async () => {
    const db = await emptyNotebook();
    await addFriend(db, 'Martín', { now: () => start, newId: () => 'f-1' });
    const { target, files, names } = memoryTarget();
    await takeSnapshot(db, target);

    expect(names()).toEqual([nameAt(0)]);
    const { header, payload } = decodeSnapshot(files.get(nameAt(0))!);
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
    await takeSnapshot(db, target);
    const { payload } = decodeSnapshot(files.get(nameAt(1))!);
    expect(decodePayload(payload, SCHEMA_VERSION).tables.setting).toEqual([]);
  });

  it('keeps the newest 10', async () => {
    const db = await emptyNotebook();
    const { target, names } = memoryTarget();
    for (let n = 0; n < 12; n++) {
      jest.setSystemTime(minutes(n));
      await takeSnapshot(db, target);
    }
    expect(names()).toEqual(Array.from({ length: 10 }, (_, i) => nameAt(i + 2)));
  });

  it('keeps the new one when the others are dated in the future', async () => {
    const db = await emptyNotebook();
    const { target, names } = memoryTarget();
    for (let n = 100; n < 110; n++) await target.upload(nameAt(n), new Uint8Array());
    await takeSnapshot(db, target);
    expect(names()).toHaveLength(10);
    expect(names()).toContain(nameAt(0));
  });

  it('loses none of several taken in the same second', async () => {
    const db = await emptyNotebook();
    const { target, names } = memoryTarget();
    await Promise.all([1, 2, 3].map(() => takeSnapshot(db, target)));
    expect(names()).toHaveLength(3);
    expect(target.upload).toHaveBeenCalledTimes(3);
  });

  it('deletes nothing and remembers no time when it could not be stored', async () => {
    const db = await emptyNotebook();
    const { target, names } = memoryTarget();
    for (let n = -11; n < 0; n++) await target.upload(nameAt(n), new Uint8Array());
    jest.mocked(target.upload).mockRejectedValueOnce(new Error('full'));
    await expect(takeSnapshot(db, target)).rejects.toThrow('full');
    expect(names()).toHaveLength(11);
    expect(await getLastSnapshotAt(db)).toBeNull();
    // And the next one isn't held up.
    await takeSnapshot(db, target);
    expect(names()).toHaveLength(10);
  });

  it('has still succeeded when an old one could not be deleted, and goes on with the rest', async () => {
    const db = await emptyNotebook();
    const { target, names } = memoryTarget();
    for (let n = -12; n < 0; n++) await target.upload(nameAt(n), new Uint8Array());
    jest.mocked(target.delete).mockRejectedValueOnce(new Error('no'));
    await takeSnapshot(db, target);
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
    await takeSnapshot(db, memoryTarget().target);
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

  it('never writes a Not encrypted one in Encrypted mode', async () => {
    const { db, names, saveNoteAt } = await backedUp();
    await setBackupMode(db, 'encrypted');
    await saveNoteAt(60);
    expect(names()).toHaveLength(1);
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
