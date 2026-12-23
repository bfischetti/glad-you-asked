import { bytesToHex, bytesToUtf8, hexToBytes, utf8ToBytes } from '@noble/ciphers/utils.js';

import {
  decodeSnapshot,
  encodeSnapshot,
  readSnapshotHeader,
  SnapshotError,
  type SnapshotErrorCode,
} from '../snapshot';

const range = (length: number, from = 0) => Uint8Array.from({ length }, (_, i) => from + i);

const KEY = range(32);
const NONCE = range(24, 64);
const PAYLOAD = utf8ToBytes('{"hola":"Martín"}');
const about = {
  createdAt: new Date('2026-12-23T15:04:05.000Z'),
  schemaVersion: 1,
  appVersion: '1.0.0',
};

const plain = () => encodeSnapshot({ ...about, payload: PAYLOAD });
const encrypted = (payload = PAYLOAD) =>
  encodeSnapshot({ ...about, payload, encryption: { key: KEY, randomBytes: () => NONCE } });

/** A file laid out by hand, so the tests don't lean on the encoder. */
function file(header: unknown, body = PAYLOAD, { magic = 'GYASNAP', version = 1 } = {}) {
  const json = utf8ToBytes(typeof header === 'string' ? header : JSON.stringify(header));
  const length = [0, 0, json.length >> 8, json.length & 0xff];
  return Uint8Array.from([...utf8ToBytes(magic), version, ...length, ...json, ...body]);
}

function codeOf(action: () => unknown): SnapshotErrorCode {
  try {
    action();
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
  cipher: 'xchacha20poly1305',
  nonce: 'QEFCQ0RFRkdISUpLTE1OT1BRUlNUVVZX',
};

describe('encodeSnapshot', () => {
  it('lays out a Not encrypted file as magic, version, header length, header, payload', () => {
    expect(plain()).toEqual(file(plainHeader));
  });

  // Built with Node's OpenSSL ChaCha20 (HChaCha20 derived by hand), not with the code under
  // test. If this changes, existing encrypted Snapshots can no longer be read.
  it('matches the fixed vector for an encrypted file', () => {
    const ciphertext = 'af1b6d1fbc815b2cadb9e6ccdb5fc8fcb0c7089edee69043ea41a38f6cf5601f8afc';
    expect(bytesToHex(encrypted())).toBe(bytesToHex(file(encryptedHeader, hexToBytes(ciphertext))));
  });

  it('asks the random source for a new 24-byte nonce each time', () => {
    const randomBytes = jest.fn((length: number) => range(length));
    encodeSnapshot({ ...about, payload: PAYLOAD, encryption: { key: KEY, randomBytes } });
    encodeSnapshot({ ...about, payload: PAYLOAD, encryption: { key: KEY, randomBytes } });
    expect(randomBytes.mock.calls).toEqual([[24], [24]]);
  });

  it('refuses a key or nonce of the wrong size', () => {
    const encode = (key: Uint8Array, nonce: Uint8Array) => () =>
      encodeSnapshot({ ...about, payload: PAYLOAD, encryption: { key, randomBytes: () => nonce } });
    expect(encode(range(16), NONCE)).toThrow(/key/);
    expect(encode(KEY, range(12))).toThrow(/random/);
  });
});

describe('readSnapshotHeader', () => {
  it('needs no key in either mode', () => {
    expect(readSnapshotHeader(plain())).toEqual({ ...about, mode: 'plain' });
    expect(readSnapshotHeader(encrypted())).toEqual({ ...about, mode: 'encrypted' });
  });

  it('ignores fields it does not know, so later versions of the app can add some', () => {
    expect(readSnapshotHeader(file({ ...plainHeader, device: 'Pixel' })).mode).toBe('plain');
  });

  it('works on a view into a larger buffer', () => {
    const padded = Uint8Array.from([9, 9, 9, ...plain()]);
    expect(readSnapshotHeader(padded.subarray(3)).mode).toBe('plain');
  });

  it('reports NotASnapshot without the magic', () => {
    for (const bytes of [
      new Uint8Array(),
      utf8ToBytes('GYA'),
      utf8ToBytes('%PDF-1.7 something else entirely'),
      file(plainHeader, PAYLOAD, { magic: 'GYASNAQ' }),
    ]) {
      expect(codeOf(() => readSnapshotHeader(bytes))).toBe('NotASnapshot');
    }
  });

  it('reports UnsupportedVersion above 1, whatever follows', () => {
    expect(codeOf(() => readSnapshotHeader(file(plainHeader, PAYLOAD, { version: 2 })))).toBe(
      'UnsupportedVersion',
    );
    expect(codeOf(() => readSnapshotHeader(utf8ToBytes('GYASNAP\u0002')))).toBe(
      'UnsupportedVersion',
    );
  });

  it.each<[string, Uint8Array]>([
    ['version 0', file(plainHeader, PAYLOAD, { version: 0 })],
    ['nothing after the magic', utf8ToBytes('GYASNAP')],
    ['a file cut off inside the header', plain().slice(0, 40)],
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
    ['a short nonce', file({ ...encryptedHeader, nonce: 'QEFC' })],
    ['a nonce that is not base64', file({ ...encryptedHeader, nonce: '***' })],
  ])('reports WrongPhraseOrCorrupt for %s', (_case, bytes) => {
    expect(codeOf(() => readSnapshotHeader(bytes))).toBe('WrongPhraseOrCorrupt');
  });
});

it.each<[string, Uint8Array]>([
  ['a bad createdAt', file({ ...plainHeader, createdAt: 'yesterday' })],
  ['no checksum', file({ ...plainHeader, sha256: undefined })],
  ['a malformed checksum', file({ ...plainHeader, sha256: 'abc' })],
  ['an encrypted header relabelled as plain', file({ ...encryptedHeader, mode: 'plain' })],
])('reports Corrupt for a Not encrypted header with %s', (_case, bytes) => {
  expect(codeOf(() => readSnapshotHeader(bytes))).toBe('Corrupt');
});

describe('decodeSnapshot', () => {
  it('round-trips a Not encrypted Snapshot', () => {
    const { header, payload } = decodeSnapshot(plain());
    expect(header).toEqual({ ...about, mode: 'plain' });
    expect(bytesToUtf8(payload)).toBe('{"hola":"Martín"}');
  });

  it('round-trips an encrypted Snapshot with the right key', () => {
    const { header, payload } = decodeSnapshot(encrypted(), KEY);
    expect(header).toEqual({ ...about, mode: 'encrypted' });
    expect(bytesToUtf8(payload)).toBe('{"hola":"Martín"}');
  });

  it.each([0, 1, 100_000])('round-trips a payload of %i bytes in both modes', (length) => {
    const payload = Uint8Array.from({ length }, (_, i) => i % 256);
    const plainFile = encodeSnapshot({ ...about, payload });
    expect(bytesToHex(decodeSnapshot(plainFile).payload)).toBe(bytesToHex(payload));
    expect(bytesToHex(decodeSnapshot(encrypted(payload), KEY).payload)).toBe(bytesToHex(payload));
  });

  it('rejects the wrong key', () => {
    expect(codeOf(() => decodeSnapshot(encrypted(), range(32, 1)))).toBe('WrongPhraseOrCorrupt');
  });

  it('rejects an encrypted Snapshot with any single byte changed', () => {
    const original = encrypted();
    for (let i = 0; i < original.length; i++) {
      const changed = original.slice();
      changed[i] = (changed[i] ?? 0) ^ 1;
      const expected = i < 7 ? 'NotASnapshot' : 'WrongPhraseOrCorrupt';
      expect([i, codeOf(() => decodeSnapshot(changed, KEY))]).toEqual([i, expected]);
    }
  });

  it('rejects an encrypted Snapshot whose header was changed but is still valid', () => {
    const body = encrypted().slice(12 + JSON.stringify(encryptedHeader).length);
    expect(decodeSnapshot(file(encryptedHeader, body), KEY).payload).toEqual(PAYLOAD);
    const forged = file({ ...encryptedHeader, createdAt: '2027-01-01T00:00:00.000Z' }, body);
    expect(readSnapshotHeader(forged).mode).toBe('encrypted');
    expect(codeOf(() => decodeSnapshot(forged, KEY))).toBe('WrongPhraseOrCorrupt');
  });

  it('rejects an encrypted Snapshot that was cut short', () => {
    expect(codeOf(() => decodeSnapshot(encrypted().slice(0, -1), KEY))).toBe(
      'WrongPhraseOrCorrupt',
    );
    const headerOnly = file(encryptedHeader, new Uint8Array());
    expect(codeOf(() => decodeSnapshot(headerOnly, KEY))).toBe('WrongPhraseOrCorrupt');
  });

  it('rejects a Not encrypted Snapshot with any single payload byte flipped', () => {
    const original = plain();
    for (let i = original.length - PAYLOAD.length; i < original.length; i++) {
      const changed = original.slice();
      changed[i] = (changed[i] ?? 0) ^ 1;
      expect([i, codeOf(() => decodeSnapshot(changed))]).toEqual([i, 'Corrupt']);
    }
  });

  it('rejects a Not encrypted Snapshot that was cut short or added to', () => {
    expect(codeOf(() => decodeSnapshot(plain().slice(0, -1)))).toBe('Corrupt');
    expect(codeOf(() => decodeSnapshot(Uint8Array.from([...plain(), 0])))).toBe('Corrupt');
  });

  it('puts no checksum in an encrypted Snapshot, where it would reveal something about the payload', () => {
    expect(bytesToUtf8(encrypted().slice(12, 182))).not.toContain('sha256');
  });

  it('treats a missing or wrong-sized key as a caller mistake, not a wrong phrase', () => {
    expect(() => decodeSnapshot(encrypted())).toThrow(/key/);
    expect(() => decodeSnapshot(encrypted(), range(16))).toThrow(/key/);
    expect(() => decodeSnapshot(encrypted())).not.toThrow(SnapshotError);
  });
});
