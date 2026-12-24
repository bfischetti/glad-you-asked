/** @jest-environment node */
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { notebookDirectory } from '@/db/notebookDirectory';

import { localBackupTarget, localBackupUri } from '../localBackupTarget';

jest.mock('@/db/notebookDirectory', () => ({ notebookDirectory: jest.fn() }));

const mockPhone = { documents: '', cutShort: false };
/** The parts of expo-file-system it uses, on a real folder. */
jest.mock('expo-file-system', () => {
  const fs = jest.requireActual('node:fs');
  const path = jest.requireActual('node:path');
  const toUri = (parts: (string | { uri: string })[]) =>
    path.join(
      ...parts.map((part) =>
        decodeURI(typeof part === 'string' ? part : part.uri).replace('file://', ''),
      ),
    );
  class File {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = toUri(parts);
    }
    get name() {
      return path.basename(this.uri);
    }
    get size() {
      return fs.existsSync(this.uri) ? fs.statSync(this.uri).size : 0;
    }
    async write(bytes: Uint8Array) {
      fs.writeFileSync(this.uri, mockPhone.cutShort ? bytes.subarray(1) : bytes);
    }
    async move(to: File) {
      if (fs.existsSync(to.uri)) throw new Error('exists');
      fs.renameSync(this.uri, to.uri);
      this.uri = to.uri;
    }
    async bytes() {
      return new Uint8Array(fs.readFileSync(this.uri));
    }
    delete() {
      fs.unlinkSync(this.uri);
    }
  }
  class Directory {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = toUri(parts);
    }
    get exists() {
      return fs.existsSync(this.uri);
    }
    create() {
      fs.mkdirSync(this.uri, { recursive: true });
    }
    list() {
      return fs.readdirSync(this.uri).map((name: string) => new File(this.uri, name));
    }
  }
  return {
    File,
    Directory,
    Paths: {
      get document() {
        return new Directory(mockPhone.documents);
      },
    },
  };
});

const name = 'glad-you-asked-20261223-100000.gyasnap';
const files = () => readdirSync(join(mockPhone.documents, 'Backups')).sort();

beforeEach(() => {
  mockPhone.documents = mkdtempSync(join(tmpdir(), 'backups-'));
  mockPhone.cutShort = false;
});
afterEach(() => rmSync(mockPhone.documents, { recursive: true }));

it('has none before the first', async () => {
  expect(await localBackupTarget.listBackups()).toEqual([]);
});

it('stores, lists, reads and deletes a Snapshot', async () => {
  await localBackupTarget.upload(name, Uint8Array.of(1, 2, 3));
  expect(files()).toEqual([name]);
  expect(await localBackupTarget.listBackups()).toEqual([
    { name, createdAt: new Date('2026-12-23T10:00:00Z') },
  ]);
  expect(await localBackupTarget.download(name)).toEqual(Uint8Array.of(1, 2, 3));
  await localBackupTarget.delete(name);
  expect(await localBackupTarget.listBackups()).toEqual([]);
});

it('never lists one that was cut short, and can store it again', async () => {
  mockPhone.cutShort = true;
  await expect(localBackupTarget.upload(name, Uint8Array.of(1, 2, 3))).rejects.toThrow('whole');
  expect(await localBackupTarget.listBackups()).toEqual([]);
  mockPhone.cutShort = false;
  await localBackupTarget.upload(name, Uint8Array.of(1, 2, 3));
  expect(files()).toEqual([name]);
});

it('leaves other files alone', async () => {
  await localBackupTarget.upload(name, Uint8Array.of(1));
  writeFileSync(join(mockPhone.documents, 'Backups', 'notes.txt'), 'Hi');
  expect((await localBackupTarget.listBackups()).map((stored) => stored.name)).toEqual([name]);
});

it("keeps them beside the notebook on iOS, out of the phone's own backups", async () => {
  const notebook = join(mockPhone.documents, 'Application Support', 'Notebook');
  jest.mocked(notebookDirectory).mockReturnValue(notebook);
  await localBackupTarget.upload(name, Uint8Array.of(1));
  expect(localBackupUri(name)).toBe(join(notebook, 'Backups', name));
  jest.mocked(notebookDirectory).mockReturnValue(undefined);
  expect(readdirSync(join(notebook, 'Backups'))).toEqual([name]);
  expect(readdirSync(mockPhone.documents)).toEqual(['Application Support']);
});
