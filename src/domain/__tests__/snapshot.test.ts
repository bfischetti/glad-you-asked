import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js';

import {
  decodeSnapshot,
  encodeSnapshot,
  readSnapshotHeader,
  SnapshotError,
  type SnapshotErrorCode,
} from '../snapshot';
import { nodeAes } from '../testing/nodeAes';
import { bytesToUtf8 } from '../utf8';

const range = (length: number, from = 0) => Uint8Array.from({ length }, (_, i) => from + i);

const KEY = range(32);
const SALT = range(32, 32);
const NONCE = range(12, 64);
const randomBytes = (length: number) => (length === 32 ? SALT : NONCE);
const PAYLOAD = utf8ToBytes('{"hola":"Martín"}');
const about = {
  createdAt: new Date('2026-12-23T15:04:05.000Z'),
  schemaVersion: 1,
  appVersion: '1.0.0',
};

const plain = () => encodeSnapshot({ ...about, payload: PAYLOAD });
const encrypted = (payload = PAYLOAD) =>
  encodeSnapshot({ ...about, payload, encryption: { key: KEY, randomBytes, aes: nodeAes } });
const open = (bytes: Uint8Array, key = KEY) => decodeSnapshot(bytes, { key, aes: nodeAes });

/** A file laid out by hand, so the tests don't lean on the encoder. */
function file(header: unknown, body = PAYLOAD, { magic = 'GYASNAP', version = 2 } = {}) {
  const json = utf8ToBytes(typeof header === 'string' ? header : JSON.stringify(header));
  const length = [0, 0, json.length >> 8, json.length & 0xff];
  return Uint8Array.from([...utf8ToBytes(magic), version, ...length, ...json, ...body]);
}

async function codeOf(action: () => unknown): Promise<SnapshotErrorCode> {
  try {
    await action();
  } catch (error) {
    if (error instanceof SnapshotError) return error.code;
    throw error;
  }
  throw new Error('Expected a SnapshotError');
}

const aboutHeader = {
  createdAt: '2026-12-23T15:04:05.000Z',
  schemaVersion: 1,
  appVersion: '1.0.0',
};
const plainHeader = {
  mode: 'plain',
  ...aboutHeader,
  // Computed with shasum, not with the code under test.
  sha256: '83531574817a6f3b03a5974ff891ac4df5f8edf0a46cde027279e9b5d92286eb',
};
const encryptedHeader = {
  mode: 'encrypted',
  ...aboutHeader,
  cipher: 'aes-256-gcm',
  salt: 'ICEiIyQlJicoKSorLC0uLzAxMjM0NTY3ODk6Ozw9Pj8=',
  nonce: 'QEFCQ0RFRkdISUpL',
};

describe('encodeSnapshot', () => {
  it('lays out a Not encrypted file as magic, version, header length, header, payload', async () => {
    expect(await plain()).toEqual(file(plainHeader));
  });

  // Computed with Node's hkdfSync and createCipheriv, and the same from CryptoKit and from Java's
  // Cipher, not with the code under test. If this changes, existing encrypted Snapshots can no
  // longer be read.
  it('matches the fixed vector for an encrypted file', async () => {
    const ciphertext = '85732ddc6a40085c2e7c303fb23ebe0a5c12c174b968a2ecdb6e19d8f3e8f519baf0';
    const vector = file(encryptedHeader, hexToBytes(ciphertext));
    expect(bytesToHex(await encrypted())).toBe(bytesToHex(vector));
    expect((await open(vector)).payload).toEqual(PAYLOAD);
  });

  it('makes two of the same notebook with nothing in common but the readable part', async () => {
    let next = 0;
    const counting = jest.fn((length: number) => new Uint8Array(length).fill(++next));
    const encode = async () => {
      const bytes = await encodeSnapshot({
        ...about,
        payload: PAYLOAD,
        encryption: { key: KEY, randomBytes: counting, aes: nodeAes },
      });
      const length = new DataView(bytes.buffer, bytes.byteOffset).getUint32(8);
      const { salt, nonce } = JSON.parse(bytesToUtf8(bytes.slice(12, 12 + length)));
      return [salt, nonce, bytesToHex(bytes.slice(12 + length))];
    };
    const [first, second] = [await encode(), await encode()];
    expect(counting.mock.calls).toEqual([[32], [12], [32], [12]]);
    first.forEach((part, i) => expect(part).not.toBe(second[i]));
  });

  it('never gives the cipher the key of the phrase itself', async () => {
    const encrypt = jest.fn(nodeAes.encrypt);
    await encodeSnapshot({
      ...about,
      payload: PAYLOAD,
      encryption: { key: KEY, randomBytes, aes: { ...nodeAes, encrypt } },
    });
    expect(encrypt.mock.lastCall![0].key).not.toEqual(KEY);
  });

  it.each([
    ['key', range(16), SALT, NONCE, /key/],
    ['salt', KEY, range(12), NONCE, /random/],
    ['nonce', KEY, SALT, range(24), /random/],
  ])('refuses a %s of the wrong size', async (_, key, salt, nonce, message) => {
    const source = (length: number) => (length === 32 ? salt : nonce);
    const encoding = encodeSnapshot({
      ...about,
      payload: PAYLOAD,
      encryption: { key, randomBytes: source, aes: nodeAes },
    });
    await expect(encoding).rejects.toThrow(message);
  });
});

describe('readSnapshotHeader', () => {
  it('needs no key in either mode', async () => {
    expect(readSnapshotHeader(await plain())).toEqual({ ...about, mode: 'plain' });
    expect(readSnapshotHeader(await encrypted())).toEqual({ ...about, mode: 'encrypted' });
  });

  it('ignores fields it does not know, so later versions of the app can add some', async () => {
    expect(readSnapshotHeader(file({ ...plainHeader, device: 'Pixel' })).mode).toBe('plain');
  });

  it('works on a view into a larger buffer', async () => {
    const padded = Uint8Array.from([9, 9, 9, ...(await plain())]);
    expect(readSnapshotHeader(padded.subarray(3)).mode).toBe('plain');
  });

  it('reports NotASnapshot without the magic', async () => {
    for (const bytes of [
      new Uint8Array(),
      utf8ToBytes('GYA'),
      utf8ToBytes('%PDF-1.7 something else entirely'),
      file(plainHeader, PAYLOAD, { magic: 'GYASNAQ' }),
    ]) {
      expect(await codeOf(() => readSnapshotHeader(bytes))).toBe('NotASnapshot');
    }
  });

  it('reports UnsupportedVersion above 2, whatever follows', async () => {
    const newer = file(plainHeader, PAYLOAD, { version: 3 });
    expect(await codeOf(() => readSnapshotHeader(newer))).toBe('UnsupportedVersion');
    expect(await codeOf(() => readSnapshotHeader(utf8ToBytes('GYASNAP\u0003')))).toBe(
      'UnsupportedVersion',
    );
  });

  it('reports OldEncryptedVersion for an encrypted one of version 1, with or without a key', async () => {
    const old = { mode: 'encrypted', ...aboutHeader, cipher: 'xchacha20poly1305', nonce: 'QEFC' };
    const bytes = file(old, PAYLOAD, { version: 1 });
    expect(await codeOf(() => readSnapshotHeader(bytes))).toBe('OldEncryptedVersion');
    expect(await codeOf(() => open(bytes))).toBe('OldEncryptedVersion');
  });

  it.each<[string, Uint8Array]>([
    ['version 0', file(plainHeader, PAYLOAD, { version: 0 })],
    ['nothing after the magic', utf8ToBytes('GYASNAP')],
    ['a file cut off inside the header', file(plainHeader).slice(0, 40)],
    [
      'a header length past the end',
      Uint8Array.from([...utf8ToBytes('GYASNAP'), 1, 255, 255, 255, 255, 123]),
    ],
    ['a header that is not JSON', file('{"mode":')],
    ['a header that is not an object', file('null')],
    ['an unknown mode', file({ ...plainHeader, mode: 'zip' })],
    ['a bad createdAt', file({ ...encryptedHeader, createdAt: 'yesterday' })],
    ['a bad schemaVersion', file({ ...encryptedHeader, schemaVersion: '1' })],
    ['no appVersion', file({ ...encryptedHeader, appVersion: undefined })],
    ['an unknown cipher', file({ ...encryptedHeader, cipher: 'rot13' })],
    ['no salt', file({ ...encryptedHeader, salt: undefined })],
    ['a short salt', file({ ...encryptedHeader, salt: 'QEFC' })],
    ['a short nonce', file({ ...encryptedHeader, nonce: 'QEFC' })],
    ['a nonce that is not base64', file({ ...encryptedHeader, nonce: '***' })],
  ])('reports WrongPhraseOrCorrupt for %s', async (_case, bytes) => {
    expect(await codeOf(() => readSnapshotHeader(bytes))).toBe('WrongPhraseOrCorrupt');
  });
});

it.each<[string, Uint8Array]>([
  ['a bad createdAt', file({ ...plainHeader, createdAt: 'yesterday' })],
  ['no checksum', file({ ...plainHeader, sha256: undefined })],
  ['a malformed checksum', file({ ...plainHeader, sha256: 'abc' })],
  ['an encrypted header relabelled as plain', file({ ...encryptedHeader, mode: 'plain' })],
])('reports Corrupt for a Not encrypted header with %s', async (_case, bytes) => {
  expect(await codeOf(() => readSnapshotHeader(bytes))).toBe('Corrupt');
});

describe('decodeSnapshot', () => {
  it('still reads a Not encrypted Snapshot of version 1', async () => {
    const { header, payload } = await decodeSnapshot(file(plainHeader, PAYLOAD, { version: 1 }));
    expect(header).toEqual({ ...about, mode: 'plain' });
    expect(payload).toEqual(PAYLOAD);
  });

  it('round-trips a Not encrypted Snapshot', async () => {
    const { header, payload } = await decodeSnapshot(await plain());
    expect(header).toEqual({ ...about, mode: 'plain' });
    expect(bytesToUtf8(payload)).toBe('{"hola":"Martín"}');
  });

  it('round-trips an encrypted Snapshot with the right key', async () => {
    const { header, payload } = await open(await encrypted());
    expect(header).toEqual({ ...about, mode: 'encrypted' });
    expect(bytesToUtf8(payload)).toBe('{"hola":"Martín"}');
  });

  it.each([0, 1, 100_000])('round-trips a payload of %i bytes in both modes', async (length) => {
    const payload = Uint8Array.from({ length }, (_, i) => i % 256);
    const plainFile = await encodeSnapshot({ ...about, payload });
    expect(bytesToHex((await decodeSnapshot(plainFile)).payload)).toBe(bytesToHex(payload));
    expect(bytesToHex((await open(await encrypted(payload))).payload)).toBe(bytesToHex(payload));
  });

  it('rejects the wrong key', async () => {
    const bytes = await encrypted();
    expect(await codeOf(() => open(bytes, range(32, 1)))).toBe('WrongPhraseOrCorrupt');
  });

  it('rejects an encrypted Snapshot with any single byte changed', async () => {
    const original = await encrypted();
    for (let i = 0; i < original.length; i++) {
      const changed = original.slice();
      changed[i] = (changed[i] ?? 0) ^ 1;
      // Byte 7 becomes a format version that doesn't exist yet.
      const expected =
        i < 7 ? 'NotASnapshot' : i === 7 ? 'UnsupportedVersion' : 'WrongPhraseOrCorrupt';
      expect([i, await codeOf(() => open(changed))]).toEqual([i, expected]);
    }
  });

  it('rejects an encrypted Snapshot whose header was changed but is still valid', async () => {
    const body = (await encrypted()).slice(12 + JSON.stringify(encryptedHeader).length);
    expect((await open(file(encryptedHeader, body))).payload).toEqual(PAYLOAD);
    const forged = file({ ...encryptedHeader, createdAt: '2027-01-01T00:00:00.000Z' }, body);
    expect(readSnapshotHeader(forged).mode).toBe('encrypted');
    expect(await codeOf(() => open(forged))).toBe('WrongPhraseOrCorrupt');
  });

  it('rejects an encrypted Snapshot that was cut short', async () => {
    const short = (await encrypted()).slice(0, -1);
    expect(await codeOf(() => open(short))).toBe('WrongPhraseOrCorrupt');
    const headerOnly = file(encryptedHeader, new Uint8Array());
    expect(await codeOf(() => open(headerOnly))).toBe('WrongPhraseOrCorrupt');
  });

  it('rejects a Not encrypted Snapshot with any single payload byte flipped', async () => {
    const original = await plain();
    for (let i = original.length - PAYLOAD.length; i < original.length; i++) {
      const changed = original.slice();
      changed[i] = (changed[i] ?? 0) ^ 1;
      expect([i, await codeOf(() => decodeSnapshot(changed))]).toEqual([i, 'Corrupt']);
    }
  });

  it('rejects a Not encrypted Snapshot that was cut short or added to', async () => {
    const bytes = await plain();
    expect(await codeOf(() => decodeSnapshot(bytes.slice(0, -1)))).toBe('Corrupt');
    expect(await codeOf(() => decodeSnapshot(Uint8Array.from([...bytes, 0])))).toBe('Corrupt');
  });

  it('puts no checksum in an encrypted Snapshot, where it would reveal something about the payload', async () => {
    expect(bytesToUtf8((await encrypted()).slice(12, -PAYLOAD.length - 16))).not.toContain(
      'sha256',
    );
  });

  it('treats a missing or wrong-sized key as a caller mistake, not a wrong phrase', async () => {
    const bytes = await encrypted();
    await expect(decodeSnapshot(bytes)).rejects.toThrow(/key/);
    await expect(open(bytes, range(16))).rejects.toThrow(/key/);
    await expect(decodeSnapshot(bytes)).rejects.not.toThrow(SnapshotError);
  });
});
