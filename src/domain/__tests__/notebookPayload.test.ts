import {
  decodePayload,
  encodePayload,
  PAYLOAD_TABLES,
  type NotebookPayload,
  type PayloadMigration,
  type PayloadTables,
} from '../notebookPayload';

const empty = Object.fromEntries(
  PAYLOAD_TABLES.map((table) => [table, []]),
) as unknown as PayloadTables;
const payload: NotebookPayload = {
  schemaVersion: 3,
  tables: {
    ...empty,
    friend: [{ id: 'f-1', name: 'Martín 🎷', created_at: 'x', archived_at: null }],
    meetup_friend: [{ meetup_id: 'm-1', friend_id: 'f-1', position: 0 }],
  },
};
const bytes = (json: unknown) => new TextEncoder().encode(JSON.stringify(json));

it('is JSON with the schema version and every table', () => {
  const json = JSON.parse(new TextDecoder().decode(encodePayload(payload)));
  expect(json).toEqual(payload);
  expect(Object.keys(json)).toEqual(['schemaVersion', 'tables']);
});

it('reads back what it wrote', () => {
  expect(decodePayload(encodePayload(payload), 3)).toEqual(payload);
});

describe('an older Snapshot', () => {
  it('needs no changes from the first versions on', () => {
    for (const schemaVersion of [1, 2]) {
      expect(decodePayload(bytes({ ...payload, schemaVersion }), 3)).toEqual(payload);
    }
  });

  it('goes through each later migration once, in order, whatever order they are listed in', () => {
    const rename =
      (version: number): PayloadMigration['up'] =>
      (tables) => ({
        ...tables,
        friend: tables.friend!.map((row) => ({ ...row, name: `${row.name}>${version}` })),
      });
    const migrations = [5, 3, 4, 2].map((version) => ({ version, up: rename(version) }));
    const upgraded = decodePayload(encodePayload(payload), 5, migrations);
    expect(upgraded.schemaVersion).toBe(5);
    expect(upgraded.tables.friend[0]!.name).toBe('Martín 🎷>4>5');
  });

  it('from before v4 has its Situations as plain Bullets', () => {
    const bullet = (
      id: string,
      kind: string | null,
      state: string | null,
      done_at: string | null,
    ) => ({
      id,
      text: `${id} #situation`,
      kind,
      state,
      done_at,
    });
    const tables = {
      ...empty,
      bullet: [
        bullet('open', 'situation', 'open', null),
        bullet('done', 'situation', 'done', 'x'),
        bullet('both', 'followup', 'done', 'x'),
        bullet('plain', null, null, null),
      ],
    };
    expect(decodePayload(bytes({ schemaVersion: 3, tables }), 4).tables).toEqual({
      ...empty,
      bullet: [
        bullet('open', null, null, null),
        bullet('done', null, null, null),
        bullet('both', 'followup', 'done', 'x'),
        bullet('plain', null, null, null),
      ],
    });
  });

  it('may lack a table that a migration adds', () => {
    const { setting: _, ...tables } = payload.tables;
    const add: PayloadMigration = { version: 4, up: (old) => ({ ...old, setting: [] }) };
    expect(decodePayload(bytes({ schemaVersion: 3, tables }), 4, [add]).tables.setting).toEqual([]);
  });

  it('is a bug in the app when a migration is missing', () => {
    expect(() => decodePayload(encodePayload(payload), 4, [])).toThrow(
      'No payload migration to schema version 4',
    );
  });
});

it('refuses one made by a newer version of the app, whatever it holds', () => {
  for (const tables of [payload.tables, 'something new']) {
    expect(() => decodePayload(bytes({ schemaVersion: 4, tables }), 3)).toThrow(
      expect.objectContaining({ name: 'SnapshotError', code: 'UnsupportedVersion' }),
    );
  }
});

it.each([
  ['not JSON', new TextEncoder().encode('{')],
  ['not text', Uint8Array.of(0xff, 0xfe)],
  ['no object', bytes([])],
  ['no version', bytes({ tables: payload.tables })],
  ['a version that is no number', bytes({ ...payload, schemaVersion: '3' })],
  ['version 0', bytes({ ...payload, schemaVersion: 0 })],
  ['no tables', bytes({ schemaVersion: 3 })],
  ['a table missing', bytes({ schemaVersion: 3, tables: { friend: [] } })],
  ['a table that is no list', bytes({ ...payload, tables: { ...empty, note: {} } })],
  ['a row that is no object', bytes({ ...payload, tables: { ...empty, note: [null] } })],
  [
    'a value SQLite has no type for',
    bytes({ ...payload, tables: { ...empty, note: [{ id: true }] } }),
  ],
])('refuses %s as damaged', (_, damaged) => {
  expect(() => decodePayload(damaged, 3)).toThrow(
    expect.objectContaining({ name: 'SnapshotError', code: 'Corrupt' }),
  );
});
