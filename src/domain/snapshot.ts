import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { bytesToUtf8, concatBytes, utf8ToBytes } from '@noble/ciphers/utils.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';

import type { RandomBytes } from './recoveryPhrase';

// The file layout, fixed by docs/adr/0004-snapshot-format-v1.md:
//   magic "GYASNAP" · format version (1 byte) · header length (4 bytes, big-endian)
//   · header (UTF-8 JSON) · body (the payload, or its ciphertext)
const MAGIC = utf8ToBytes('GYASNAP');
const FORMAT_VERSION = 1;
const HEADER_START = MAGIC.length + 1 + 4;

const CIPHER = 'xchacha20poly1305';
const KEY_BYTES = 32;
const NONCE_BYTES = 24;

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
  };
}

export function encodeSnapshot({
  payload,
  createdAt,
  schemaVersion,
  appVersion,
  encryption,
}: EncodeSnapshotInput): Uint8Array {
  const about = { createdAt: createdAt.toISOString(), schemaVersion, appVersion };
  if (!encryption) {
    const header = { mode: 'plain', ...about, sha256: bytesToHex(sha256(payload)) };
    return assemble(utf8ToBytes(JSON.stringify(header)), payload);
  }

  const { key, randomBytes } = encryption;
  assertKey(key);
  const nonce = randomBytes(NONCE_BYTES);
  if (nonce.length !== NONCE_BYTES) {
    throw new Error(`Expected ${NONCE_BYTES} random bytes, got ${nonce.length}`);
  }
  const header = utf8ToBytes(
    JSON.stringify({ mode: 'encrypted', ...about, cipher: CIPHER, nonce: toBase64(nonce) }),
  );
  return assemble(header, xchacha20poly1305(key, nonce, header).encrypt(payload));
}

/** Reads the header without a key. Throws a `SnapshotError` if the file isn't readable. */
export function readSnapshotHeader(file: Uint8Array): SnapshotHeader {
  return parse(file).header;
}

/**
 * Reads a whole Snapshot. An encrypted one needs its key: check the mode with
 * `readSnapshotHeader` first. Throws a `SnapshotError` if the file can't be read.
 */
export function decodeSnapshot(
  file: Uint8Array,
  key?: Uint8Array,
): { header: SnapshotHeader; payload: Uint8Array } {
  const { header, headerBytes, protection, body } = parse(file);
  if ('checksum' in protection) {
    if (bytesToHex(sha256(body)) !== protection.checksum) throw new SnapshotError('Corrupt');
    return { header, payload: body };
  }

  if (!key) throw new Error('An encrypted Snapshot needs a key');
  assertKey(key);
  try {
    return { header, payload: xchacha20poly1305(key, protection.nonce, headerBytes).decrypt(body) };
  } catch {
    // Authentication failed. The cipher can't tell a wrong key from a changed file.
    throw new SnapshotError('WrongPhraseOrCorrupt');
  }
}

interface ParsedSnapshot {
  readonly header: SnapshotHeader;
  readonly headerBytes: Uint8Array;
  /** A SHA-256 of the payload (hex) when Not encrypted, the cipher's nonce when encrypted. */
  readonly protection: { readonly checksum: string } | { readonly nonce: Uint8Array };
  readonly body: Uint8Array;
}

function parse(file: Uint8Array): ParsedSnapshot {
  if (!MAGIC.every((byte, i) => file[i] === byte)) throw new SnapshotError('NotASnapshot');
  const version = file[MAGIC.length];
  if (version !== undefined && version > FORMAT_VERSION) {
    throw new SnapshotError('UnsupportedVersion');
  }
  if (version !== FORMAT_VERSION || file.length < HEADER_START) {
    throw new SnapshotError('WrongPhraseOrCorrupt');
  }

  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  const headerEnd = HEADER_START + view.getUint32(MAGIC.length + 1);
  if (headerEnd > file.length) throw new SnapshotError('WrongPhraseOrCorrupt');

  const headerBytes = file.subarray(HEADER_START, headerEnd);
  return { ...parseHeader(headerBytes), headerBytes, body: file.subarray(headerEnd) };
}

function parseHeader(bytes: Uint8Array): Pick<ParsedSnapshot, 'header' | 'protection'> {
  const json = parseJsonObject(bytes);
  const { mode, schemaVersion, appVersion, cipher } = json;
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
    return { header: { mode, ...about }, protection: { nonce: parseNonce(json.nonce) } };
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

function parseNonce(value: unknown): Uint8Array {
  try {
    const nonce = Uint8Array.from(atob(String(value)), (char) => char.charCodeAt(0));
    if (nonce.length === NONCE_BYTES) return nonce;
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

function assertKey(key: Uint8Array): void {
  if (key.length !== KEY_BYTES) {
    throw new Error(`A snapshot key is ${KEY_BYTES} bytes, got ${key.length}`);
  }
}

function toBase64(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes));
}
