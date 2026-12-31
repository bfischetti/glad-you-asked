/** @jest-environment node */
import type { DatabaseSync } from 'node:sqlite';

import {
  decodePayload,
  encodePayload,
  PAYLOAD_TABLES,
  payloadMigrations,
  type NotebookPayload,
  type PayloadRow,
  type PayloadTable,
} from '@/domain/notebookPayload';
import { decodeSnapshot, encodeSnapshot } from '@/domain/snapshot';

import { initDatabase } from '..';
import { setBulletDone } from '../brief';
import type { RepoDeps } from '../deps';
import { keepDraft } from '../drafts';
import { addFriend, archiveFriend } from '../friends';
import { createMeetup } from '../meetups';
import { migrations } from '../migrations';
import { addImportantDate } from '../importantDates';
import { exportNotebook, restoreNotebook, SCHEMA_VERSION } from '../notebook';
import { getNote, saveMeetupNote, saveStandaloneNote } from '../notes';
import { addRelation } from '../relations';
import { storeReminder } from '../reminders';
import {
  getNotificationTimings,
  markNotificationPermissionAsked,
  setNotificationTiming,
  wasNotificationPermissionAsked,
} from '../settings';
import { openTestDatabase } from '../testing/node-sqlite';

const UNORDERED: Record<string, string> = { bullet_tag: 'bullet_id, tag', setting: 'key' };

/**
 * Every row of every table, also those that never leave the phone. In the order added, except
 * where that has no meaning.
 */
function dump(raw: DatabaseSync) {
  const tables = raw
    .prepare("SELECT name FROM sqlite_schema WHERE type = 'table' ORDER BY name")
    .all() as { name: string }[];
  return Object.fromEntries(
    tables.map(({ name }) => [
      name,
      raw
        .prepare(`SELECT * FROM ${name} ORDER BY ${UNORDERED[name] ?? 'rowid'}`)
        .all()
        .map((row) => ({ ...row })),
    ]),
  );
}

async function emptyNotebook() {
  const { db, raw } = openTestDatabase();
  await initDatabase(db);
  return { db, raw };
}

/** Something in every table and in every column that may be empty. */
async function fullNotebook() {
  const { db, raw } = await emptyNotebook();
  let n = 0;
  const deps: RepoDeps = { now: () => new Date(2026, 11, 23, 15), newId: () => `id-${++n}` };
  const zoe = (await addFriend(db, "Zoë O'Hara 🎷", deps)).id;
  const ana = (await addFriend(db, 'Ana', deps)).id;
  await archiveFriend(db, ana, deps);
  await addRelation(db, zoe, { name: 'Mum', relation: 'mother', note: 'Lives in "Rome"' }, deps);
  await addRelation(db, zoe, { name: 'Rex', relation: '', note: '' }, deps);
  await addImportantDate(
    db,
    zoe,
    { kind: 'birthday', label: null, month: 2, day: 29, year: 1992 },
    deps,
  );
  await addImportantDate(
    db,
    ana,
    { kind: 'other', label: 'New job', month: 9, day: 2, year: null },
    deps,
  );
  const meetupId = await createMeetup(
    db,
    { startsAt: new Date(2026, 11, 23, 12), place: 'Bar Lucía', friendIds: [zoe, ana] },
    // Planned the day before; it is over by now.
    { ...deps, now: () => new Date(2026, 11, 22, 15) },
  );
  await createMeetup(
    db,
    { startsAt: new Date(2026, 11, 28, 20), place: null, friendIds: [ana] },
    deps,
  );
  await saveMeetupNote(
    db,
    { meetupId, friendId: zoe, bullets: ['Visa #followup', 'IVF #followup #sensitive', 'Jazz'] },
    deps,
  );
  const noteId = await saveStandaloneNote(
    db,
    { friendId: ana, spokeOn: '2026-12-01', bullets: ['Two\nlines #followup #work'] },
    deps,
  );
  await setBulletDone(db, (await getNote(db, noteId!))!.bullets[0]!.id, deps.now());
  await setNotificationTiming(db, 'before', '1h');
  await markNotificationPermissionAsked(db);
  await storeReminder(db, { meetupId, kind: 'after', osId: 'os-1', firesAt: deps.now() });
  await keepDraft(
    db,
    'd-1',
    { friendId: zoe, noteId: null, meetupId: null },
    { spokeOn: '2026-12-20', bullets: [{ id: null, text: 'Half a thought' }] },
    deps,
  );
  return { db, raw, zoe, deps };
}

/** The way it goes through a file and back. */
async function throughFile(payload: NotebookPayload): Promise<NotebookPayload> {
  const file = await encodeSnapshot({
    payload: encodePayload(payload),
    createdAt: new Date(),
    schemaVersion: payload.schemaVersion,
    appVersion: '1.0.0',
  });
  return decodePayload((await decodeSnapshot(file)).payload, SCHEMA_VERSION);
}

const withRows = (payload: NotebookPayload, table: PayloadTable, rows: readonly PayloadRow[]) => ({
  ...payload,
  tables: { ...payload.tables, [table]: rows },
});

it('has something in every table, so the tests below cover them all', async () => {
  const { raw } = await fullNotebook();
  for (const [table, rows] of Object.entries(dump(raw))) {
    expect([table, rows.length > 0]).toEqual([table, true]);
  }
});

it('exports every row and column, except what belongs to the phone', async () => {
  const { db, raw } = await fullNotebook();
  const { scheduled_notification: _, draft: __, setting, ...everything } = dump(raw);
  expect(setting).toHaveLength(2);
  expect(await exportNotebook(db)).toEqual({
    schemaVersion: SCHEMA_VERSION,
    tables: { ...everything, setting: [{ key: 'notification_timing_before', value: '1h' }] },
  });
});

it('comes back identical on a new phone', async () => {
  const { db, raw } = await fullNotebook();
  const before = dump(raw);
  const payload = await throughFile(await exportNotebook(db));

  const phone = await emptyNotebook();
  await restoreNotebook(phone.db, payload);
  expect(dump(phone.raw)).toEqual({
    ...before,
    scheduled_notification: [],
    draft: [],
    setting: [{ key: 'notification_timing_before', value: '1h' }],
  });
  expect(await exportNotebook(phone.db)).toEqual(payload);
  expect(phone.raw.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
});

it('replaces everything that was there, but keeps what belongs to the phone', async () => {
  const { db, raw, zoe, deps } = await fullNotebook();
  const { db: other } = await emptyNotebook();
  await addFriend(other, 'Ben', { now: deps.now, newId: () => 'ben' });
  await saveStandaloneNote(db, { friendId: zoe, spokeOn: '2026-12-02', bullets: ['Later'] }, deps);

  await restoreNotebook(db, await throughFile(await exportNotebook(other)));
  const { friend, setting, ...rest } = dump(raw);
  expect(friend).toMatchObject([{ id: 'ben', name: 'Ben' }]);
  expect(setting).toEqual([{ key: 'notification_permission_asked', value: 'yes' }]);
  for (const [table, rows] of Object.entries(rest)) expect([table, rows]).toEqual([table, []]);
  expect(await getNotificationTimings(db)).toEqual(await getNotificationTimings(other));
});

it('goes back to an earlier Snapshot of the same notebook', async () => {
  const { db, raw, zoe, deps } = await fullNotebook();
  const { scheduled_notification: _, draft: __, ...before } = dump(raw);
  const payload = await exportNotebook(db);
  await saveStandaloneNote(db, { friendId: zoe, spokeOn: '2026-12-02', bullets: ['Later'] }, deps);
  await restoreNotebook(db, payload);
  expect(dump(raw)).toMatchObject({ ...before, scheduled_notification: [], draft: [] });
});

it('restores a Snapshot of v3: Situations as plain Bullets, and no Important dates', async () => {
  const { db } = await fullNotebook();
  const { important_date: _, ...tables } = (await exportNotebook(db)).tables;
  const old = tables.bullet.map((row) =>
    row.text === 'Jazz'
      ? { ...row, text: 'Moving #situation', kind: 'situation', state: 'open' }
      : row,
  );
  // Only as JSON: today's type has every table.
  const file = await encodeSnapshot({
    payload: new TextEncoder().encode(
      JSON.stringify({ schemaVersion: 3, tables: { ...tables, bullet: old } }),
    ),
    createdAt: new Date(),
    schemaVersion: 3,
    appVersion: '1.0.0',
  });

  const phone = await emptyNotebook();
  await restoreNotebook(
    phone.db,
    decodePayload((await decodeSnapshot(file)).payload, SCHEMA_VERSION),
  );
  const restored = (await exportNotebook(phone.db)).tables;
  // There were none before v5.
  expect(restored.important_date).toEqual([]);
  const bullets = restored.bullet;
  expect(bullets.find(({ text }) => text === 'Moving #situation')).toMatchObject({
    kind: null,
    state: null,
    done_at: null,
  });
  expect(bullets.filter(({ kind }) => kind === 'followup')).toHaveLength(3);
});

it("never takes the phone's own settings from a Snapshot", async () => {
  const { db } = await emptyNotebook();
  const payload = await exportNotebook(db);
  await restoreNotebook(
    db,
    withRows(payload, 'setting', [{ key: 'notification_permission_asked', value: 'yes' }]),
  );
  expect(await wasNotificationPermissionAsked(db)).toBe(false);
});

it('restores a large notebook whole', async () => {
  const { db, raw } = await emptyNotebook();
  const friends = Array.from({ length: 1234 }, (_, i) => ({
    id: `f-${i}`,
    name: `Friend ${i}`,
    created_at: '2026-12-23T15:00:00.000Z',
    archived_at: null,
  }));
  await restoreNotebook(db, withRows(await exportNotebook(db), 'friend', friends));
  expect(dump(raw).friend).toEqual(friends);
});

describe('when it fails, nothing changes', () => {
  const tag = { bullet_id: 'gone', tag: 'work' };
  it.each<[string, PayloadTable, PayloadRow, string]>([
    // The last table with a parent: everything else was already replaced.
    ['a row whose parent is missing', 'bullet_tag', tag, 'FOREIGN KEY'],
    ['a column missing', 'bullet_tag', { tag: 'work' }, 'Corrupt'],
    ['another column instead', 'bullet_tag', { bullet_id: 'b', 'tag) --': 'x' }, 'Corrupt'],
    ['a column too many', 'bullet_tag', { ...tag, more: 1 }, 'Corrupt'],
  ])('with %s', async (_, table, row, message) => {
    const { db, raw } = await fullNotebook();
    const before = dump(raw);
    const payload = withRows(await exportNotebook((await emptyNotebook()).db), table, [row]);
    await expect(restoreNotebook(db, payload)).rejects.toThrow(message);
    expect(dump(raw)).toEqual(before);
  });

  it('with a payload that was not upgraded', async () => {
    const { db, raw } = await fullNotebook();
    const before = dump(raw);
    const payload = { ...(await exportNotebook(db)), schemaVersion: SCHEMA_VERSION - 1 };
    await expect(restoreNotebook(db, payload)).rejects.toThrow('Not upgraded');
    expect(dump(raw)).toEqual(before);
  });
});

it('exports no half-finished write', async () => {
  const { db, zoe, deps } = await fullNotebook();
  const saving = saveStandaloneNote(
    db,
    { friendId: zoe, spokeOn: '2026-12-02', bullets: ['One', 'Two'] },
    deps,
  );
  const { tables } = await exportNotebook(db);
  const noteId = await saving;
  expect(tables.bullet.filter((bullet) => bullet.note_id === noteId)).toHaveLength(2);
});

describe('after a schema change', () => {
  it('has a payload migration for every schema migration after the first', () => {
    expect(payloadMigrations.map(({ version }) => version)).toEqual(
      migrations.slice(1).map(({ version }) => version),
    );
  });

  it('knows every table but those that belong to the phone', async () => {
    const { raw } = await emptyNotebook();
    expect(Object.keys(dump(raw)).sort()).toEqual(
      [...PAYLOAD_TABLES, 'scheduled_notification', 'draft'].sort(),
    );
  });
});
