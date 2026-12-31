import { utf8ToBytes } from '@noble/hashes/utils.js';

import { SnapshotError } from './snapshot';
import { bytesToUtf8 } from './utf8';

/** The notebook's tables in a Snapshot. What belongs to one phone only is not among them. */
export const PAYLOAD_TABLES = [
  'friend',
  'relation',
  'important_date',
  'meetup',
  'meetup_friend',
  'note',
  'bullet',
  'bullet_tag',
  'setting',
] as const;
export type PayloadTable = (typeof PAYLOAD_TABLES)[number];

export type PayloadValue = string | number | null;
/** A row as stored: column name to value. */
export type PayloadRow = Readonly<Record<string, PayloadValue>>;
export type PayloadTables = Readonly<Record<PayloadTable, readonly PayloadRow[]>>;

/** What a Snapshot holds: every row of the notebook, and the schema they were written with. */
export interface NotebookPayload {
  readonly schemaVersion: number;
  readonly tables: PayloadTables;
}

/** Tables of an older schema, which may lack some or have others. */
export type OldPayloadTables = Readonly<Record<string, readonly PayloadRow[]>>;

export interface PayloadMigration {
  /** Schema version the tables have afterwards. Same numbers as in `src/db/migrations`. */
  readonly version: number;
  readonly up: (tables: OldPayloadTables) => OldPayloadTables;
}

const unchanged = (tables: OldPayloadTables) => tables;

const withoutSituations = (tables: OldPayloadTables): OldPayloadTables =>
  tables.bullet
    ? {
        ...tables,
        bullet: tables.bullet.map((row) =>
          row.kind === 'situation' ? { ...row, kind: null, state: null, done_at: null } : row,
        ),
      }
    : tables;

/**
 * Brings the tables of an old Snapshot to today's schema, one step per schema migration. A
 * migration in `src/db/migrations` needs one here too, even if it changes nothing in a
 * Snapshot. Never edit one that has shipped.
 */
export const payloadMigrations: readonly PayloadMigration[] = [
  // v1 was the empty baseline, v2 the first notebook. No Snapshots were made before v3.
  { version: 2, up: unchanged },
  // scheduled_notification only, which isn't in a Snapshot.
  { version: 3, up: unchanged },
  // Situations became plain Bullets.
  { version: 4, up: withoutSituations },
  { version: 5, up: (tables) => ({ ...tables, important_date: [] }) },
  // draft only, which isn't in a Snapshot.
  { version: 6, up: unchanged },
];

/** The payload as the bytes `encodeSnapshot` takes. */
export function encodePayload(payload: NotebookPayload): Uint8Array {
  return utf8ToBytes(JSON.stringify(payload));
}

/**
 * Reads the bytes from `decodeSnapshot`, upgraded to `schemaVersion`. Throws a `SnapshotError`:
 * `UnsupportedVersion` if a newer version of the app made it, `Corrupt` if it isn't a payload.
 */
export function decodePayload(
  bytes: Uint8Array,
  schemaVersion: number,
  migrations: readonly PayloadMigration[] = payloadMigrations,
): NotebookPayload {
  const { schemaVersion: from, tables: stored } = parse(bytes);
  // Before looking at the tables: a newer version may hold anything.
  if (from > schemaVersion) throw new SnapshotError('UnsupportedVersion');
  if (!isTables(stored)) throw new SnapshotError('Corrupt');

  let tables = stored;
  for (let version = from + 1; version <= schemaVersion; version++) {
    const migration = migrations.find((m) => m.version === version);
    if (!migration) throw new Error(`No payload migration to schema version ${version}`);
    tables = migration.up(tables);
  }
  if (!hasEveryTable(tables)) throw new SnapshotError('Corrupt');
  return { schemaVersion, tables };
}

function parse(bytes: Uint8Array): { schemaVersion: number; tables: unknown } {
  let json: unknown;
  try {
    json = JSON.parse(bytesToUtf8(bytes));
  } catch {
    throw new SnapshotError('Corrupt');
  }
  if (!isObject(json)) throw new SnapshotError('Corrupt');
  const { schemaVersion, tables } = json;
  if (typeof schemaVersion !== 'number' || !Number.isInteger(schemaVersion) || schemaVersion < 1) {
    throw new SnapshotError('Corrupt');
  }
  return { schemaVersion, tables };
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isValue = (value: unknown): value is PayloadValue =>
  value === null || typeof value === 'string' || typeof value === 'number';

const isTables = (value: unknown): value is OldPayloadTables =>
  isObject(value) &&
  Object.values(value).every(
    (rows) =>
      Array.isArray(rows) &&
      rows.every((row) => isObject(row) && Object.values(row).every(isValue)),
  );

const hasEveryTable = (tables: OldPayloadTables): tables is PayloadTables =>
  PAYLOAD_TABLES.every((table) => tables[table] !== undefined);
