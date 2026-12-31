import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, concatBytes, utf8ToBytes } from '@noble/hashes/utils.js';

import type { RandomBytes } from './recoveryPhrase';
import { bytesToUtf8 } from './utf8';

// The file layout, fixed by docs/adr/0004-snapshot-format-v1.md:
//   magic "GYASNAP" · format version (1 byte) · header length (4 bytes, big-endian)
//   · header (UTF-8 JSON) · body (the payload, or its ciphertext)
const MAGIC = utf8ToBytes('GYASNAP');
const FORMAT_VERSION = 2;
/** Same layout, but its encryption is no longer in the app. */
const OLD_FORMAT_VERSION = 1;
const HEADER_START = MAGIC.length + 1 + 4;

const CIPHER = 'aes-256-gcm';
const FILE_KEY_INFO = 'snapshot-file-key-v2';
const KEY_BYTES = 32;
const SALT_BYTES = 32;
const NONCE_BYTES = 12;

interface AesGcmInput {
  readonly key: Uint8Array;
  readonly nonce: Uint8Array;
  readonly additionalData: Uint8Array;
}

/**
 * The phone's AES-256-GCM, passed in to keep this module pure. Its ciphertext ends with the 16-byte
 * tag. `decrypt` rejects if the key is wrong or anything was changed.
 */
export interface AesGcm {
  encrypt(input: AesGcmInput & { readonly plaintext: Uint8Array }): Promise<Uint8Array>;
  decrypt(input: AesGcmInput & { readonly ciphertext: Uint8Array }): Promise<Uint8Array>;
}

/** What can be known about a Snapshot without its Recovery phrase. */
export interface SnapshotHeader {
  readonly mode: 'plain' | 'encrypted';
  readonly createdAt: Date;
  /** Version of the notebook schema the payload was written with. */
  readonly schemaVersion: number;
  readonly appVersion: string;
}

export type SnapshotErrorCode =
  | 'NotASnapshot'
  | 'UnsupportedVersion'
  /** Encrypted by a test version from before format version 2. No phrase opens it any more. */
  | 'OldEncryptedVersion'
  /** A Not encrypted Snapshot that is damaged. */
  | 'Corrupt'
  /** Any other damage: with encryption it can't be told apart from a wrong phrase. */
  | 'WrongPhraseOrCorrupt';

/** A file that can't be read as a Snapshot. */
export class SnapshotError extends Error {
  constructor(readonly code: SnapshotErrorCode) {
    super(`Can't read Snapshot: ${code}`);
    this.name = 'SnapshotError';
  }
}

export interface EncodeSnapshotInput extends Omit<SnapshotHeader, 'mode'> {
  readonly payload: Uint8Array;
  /** Leave out for a Not encrypted Snapshot. */
  readonly encryption?: {
    /** From `deriveSnapshotKey`. */
    readonly key: Uint8Array;
    readonly randomBytes: RandomBytes;
    readonly aes: AesGcm;
  };
}

export async function encodeSnapshot({
  payload,
  createdAt,
  schemaVersion,
  appVersion,
  encryption,
}: EncodeSnapshotInput): Promise<Uint8Array> {
  const about = { createdAt: createdAt.toISOString(), schemaVersion, appVersion };
  if (!encryption) {
    const header = { mode: 'plain', ...about, sha256: bytesToHex(sha256(payload)) };
    return assemble(utf8ToBytes(JSON.stringify(header)), payload);
  }

  const { key, randomBytes, aes } = encryption;
  assertKey(key);
  const salt = takeRandom(randomBytes, SALT_BYTES);
  const nonce = takeRandom(randomBytes, NONCE_BYTES);
  const header = utf8ToBytes(
    JSON.stringify({
      mode: 'encrypted',
      ...about,
      cipher: CIPHER,
      salt: toBase64(salt),
      nonce: toBase64(nonce),
    }),
  );
  const ciphertext = await aes.encrypt({
    key: fileKey(key, salt),
    nonce,
    additionalData: header,
    plaintext: payload,
  });
  return assemble(header, ciphertext);
}

/** Reads the header without a key. Throws a `SnapshotError` if the file isn't readable. */
export function readSnapshotHeader(file: Uint8Array): SnapshotHeader {
  return parse(file).header;
}

/**
 * Reads a whole Snapshot. An encrypted one needs its key: check the mode with
 * `readSnapshotHeader` first. Rejects with a `SnapshotError` if the file can't be read.
 */
export async function decodeSnapshot(
  file: Uint8Array,
  encryption?: {
    /** From `deriveSnapshotKey`. */
    readonly key: Uint8Array;
    readonly aes: AesGcm;
  },
): Promise<{ header: SnapshotHeader; payload: Uint8Array }> {
  const { header, headerBytes, protection, body } = parse(file);
  if ('checksum' in protection) {
    if (bytesToHex(sha256(body)) !== protection.checksum) throw new SnapshotError('Corrupt');
    return { header, payload: body };
  }

  if (!encryption) throw new Error('An encrypted Snapshot needs a key');
  const { key, aes } = encryption;
  assertKey(key);
  const { salt, nonce } = protection;
  try {
    const payload = await aes.decrypt({
      key: fileKey(key, salt),
      nonce,
      additionalData: headerBytes,
      ciphertext: body,
    });
    return { header, payload };
  } catch {
    // Authentication failed. The cipher can't tell a wrong key from a changed file.
    throw new SnapshotError('WrongPhraseOrCorrupt');
  }
}

/** Every Snapshot has its own: a random 12-byte nonce is too short to use again and again with one key. */
const fileKey = (key: Uint8Array, salt: Uint8Array): Uint8Array =>
  hkdf(sha256, key, salt, utf8ToBytes(FILE_KEY_INFO), KEY_BYTES);

interface ParsedSnapshot {
  readonly header: SnapshotHeader;
  readonly headerBytes: Uint8Array;
  /** A SHA-256 of the payload (hex) when Not encrypted. */
  readonly protection:
    { readonly checksum: string } | { readonly salt: Uint8Array; readonly nonce: Uint8Array };
  readonly body: Uint8Array;
}

function parse(file: Uint8Array): ParsedSnapshot {
  if (!MAGIC.every((byte, i) => file[i] === byte)) throw new SnapshotError('NotASnapshot');
  const version = file[MAGIC.length];
  if (version !== undefined && version > FORMAT_VERSION) {
    throw new SnapshotError('UnsupportedVersion');
  }
  if (
    (version !== FORMAT_VERSION && version !== OLD_FORMAT_VERSION) ||
    file.length < HEADER_START
  ) {
    throw new SnapshotError('WrongPhraseOrCorrupt');
  }

  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  const headerEnd = HEADER_START + view.getUint32(MAGIC.length + 1);
  if (headerEnd > file.length) throw new SnapshotError('WrongPhraseOrCorrupt');

  const headerBytes = file.subarray(HEADER_START, headerEnd);
  return { ...parseHeader(headerBytes, version), headerBytes, body: file.subarray(headerEnd) };
}

function parseHeader(
  bytes: Uint8Array,
  version: number,
): Pick<ParsedSnapshot, 'header' | 'protection'> {
  const json = parseJsonObject(bytes);
  const { mode, schemaVersion, appVersion, cipher } = json;
  if (mode === 'encrypted' && version === OLD_FORMAT_VERSION) {
    throw new SnapshotError('OldEncryptedVersion');
  }
  const damaged = new SnapshotError(mode === 'plain' ? 'Corrupt' : 'WrongPhraseOrCorrupt');
  const createdAt = new Date(typeof json.createdAt === 'string' ? json.createdAt : NaN);
  if (
    Number.isNaN(createdAt.getTime()) ||
    typeof schemaVersion !== 'number' ||
    !Number.isInteger(schemaVersion) ||
    typeof appVersion !== 'string'
  ) {
    throw damaged;
  }

  const about = { createdAt, schemaVersion, appVersion };
  if (mode === 'plain' && typeof json.sha256 === 'string' && /^[0-9a-f]{64}$/.test(json.sha256)) {
    return { header: { mode, ...about }, protection: { checksum: json.sha256 } };
  }
  if (mode === 'encrypted' && cipher === CIPHER) {
    return {
      header: { mode, ...about },
      protection: {
        salt: parseBase64(json.salt, SALT_BYTES),
        nonce: parseBase64(json.nonce, NONCE_BYTES),
      },
    };
  }
  throw damaged;
}

function parseJsonObject(bytes: Uint8Array): Record<string, unknown> {
  try {
    const json: unknown = JSON.parse(bytesToUtf8(bytes));
    if (typeof json === 'object' && json !== null) return json as Record<string, unknown>;
  } catch {
    // Not JSON: reported below.
  }
  throw new SnapshotError('WrongPhraseOrCorrupt');
}

function parseBase64(value: unknown, length: number): Uint8Array {
  try {
    const bytes = Uint8Array.from(atob(String(value)), (char) => char.charCodeAt(0));
    if (bytes.length === length) return bytes;
  } catch {
    // Not base64: reported below.
  }
  throw new SnapshotError('WrongPhraseOrCorrupt');
}

function assemble(header: Uint8Array, body: Uint8Array): Uint8Array {
  const headerLength = new Uint8Array(4);
  new DataView(headerLength.buffer).setUint32(0, header.length);
  return concatBytes(MAGIC, Uint8Array.of(FORMAT_VERSION), headerLength, header, body);
}

function takeRandom(randomBytes: RandomBytes, length: number): Uint8Array {
  const bytes = randomBytes(length);
  if (bytes.length !== length) {
    throw new Error(`Expected ${length} random bytes, got ${bytes.length}`);
  }
  return bytes;
}

function assertKey(key: Uint8Array): void {
  if (key.length !== KEY_BYTES) {
    throw new Error(`A snapshot key is ${KEY_BYTES} bytes, got ${key.length}`);
  }
}

function toBase64(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes));
}
