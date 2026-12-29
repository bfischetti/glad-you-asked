/** @jest-environment node */
import type { DatabaseSync } from 'node:sqlite';

import { initDatabase } from '..';
import { migrations } from '../migrations';
import { openTestDatabase } from '../testing/node-sqlite';

const NOW = '2026-12-23T15:00:00.000Z';

async function freshNotebook() {
  const { db, raw } = openTestDatabase();
  const result = await initDatabase(db);
  return { db, raw, result };
}

function columns(raw: DatabaseSync, table: string): string[] {
  return (raw.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map(
    (c) => c.name,
  );
}

function count(raw: DatabaseSync, table: string): number {
  return (raw.prepare(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n;
}

function addFriend(raw: DatabaseSync, id: string, name = 'Martín') {
  raw.prepare('INSERT INTO friend (id, name, created_at) VALUES (?, ?, ?)').run(id, name, NOW);
}

function addMeetup(raw: DatabaseSync, id: string, friendIds: string[]) {
  raw
    .prepare('INSERT INTO meetup (id, starts_at, place, created_at) VALUES (?, ?, ?, ?)')
    .run(id, '2026-12-24T19:00:00.000Z', null, NOW);
  friendIds.forEach((friendId, position) =>
    raw
      .prepare('INSERT INTO meetup_friend (meetup_id, friend_id, position) VALUES (?, ?, ?)')
      .run(id, friendId, position),
  );
}

function addNote(
  raw: DatabaseSync,
  id: string,
  friendId: string,
  meetupId: string | null,
  spokeOn = '2026-12-24',
) {
  raw
    .prepare(
      `INSERT INTO note (id, friend_id, meetup_id, spoke_on, written_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(id, friendId, meetupId, spokeOn, NOW, NOW);
}

function addBullet(
  raw: DatabaseSync,
  id: string,
  noteId: string,
  text: string,
  kind: string | null = null,
  state: string | null = null,
  doneAt: string | null = null,
) {
  raw
    .prepare(
      `INSERT INTO bullet (id, note_id, position, text, kind, state, done_at)
       VALUES (?, ?, 0, ?, ?, ?, ?)`,
    )
    .run(id, noteId, text, kind, state, doneAt);
}

describe('notebook schema', () => {
  it('creates every table with its columns', async () => {
    const { raw } = await freshNotebook();

    expect(columns(raw, 'friend')).toEqual(['id', 'name', 'created_at', 'archived_at']);
    expect(columns(raw, 'relation')).toEqual([
      'id',
      'friend_id',
      'name',
      'relation',
      'note',
      'position',
      'created_at',
    ]);
    expect(columns(raw, 'important_date')).toEqual([
      'id',
      'friend_id',
      'kind',
      'label',
      'month',
      'day',
      'year',
      'created_at',
    ]);
    expect(columns(raw, 'meetup')).toEqual(['id', 'starts_at', 'place', 'created_at']);
    expect(columns(raw, 'meetup_friend')).toEqual(['meetup_id', 'friend_id', 'position']);
    expect(columns(raw, 'note')).toEqual([
      'id',
      'friend_id',
      'meetup_id',
      'spoke_on',
      'written_at',
      'updated_at',
    ]);
    expect(columns(raw, 'bullet')).toEqual([
      'id',
      'note_id',
      'position',
      'text',
      'kind',
      'state',
      'done_at',
    ]);
    expect(columns(raw, 'bullet_tag')).toEqual(['bullet_id', 'tag']);
    expect(columns(raw, 'scheduled_notification')).toEqual([
      'meetup_id',
      'kind',
      'os_notification_id',
      'fires_at',
    ]);
    expect(columns(raw, 'setting')).toEqual(['key', 'value']);
    expect(columns(raw, 'draft')).toEqual([
      'id',
      'friend_id',
      'note_id',
      'meetup_id',
      'spoke_on',
      'bullets',
      'changed_at',
    ]);
  });

  it('switches foreign keys on for the connection, including during migrations', async () => {
    const { db, raw } = openTestDatabase();
    let duringMigration: unknown;
    await initDatabase(db, [
      ...migrations,
      {
        version: migrations.length + 1,
        up: async () => {
          duringMigration = raw.prepare('PRAGMA foreign_keys').get();
        },
      },
    ]);

    expect(raw.prepare('PRAGMA foreign_keys').get()).toEqual({ foreign_keys: 1 });
    expect(duringMigration).toEqual({ foreign_keys: 1 });
  });

  it('applies nothing again when the app starts a second time', async () => {
    const { db, raw, result } = await freshNotebook();
    addFriend(raw, 'f1');

    const again = await initDatabase(db);

    expect(result.applied.length).toBe(migrations.length);
    expect(again.applied).toEqual([]);
    expect(count(raw, 'friend')).toBe(1);
  });

  it('v4 turns Situations into plain Bullets, and changes nothing else', async () => {
    const { db, raw } = openTestDatabase();
    await initDatabase(db, migrations.slice(0, 3));
    addFriend(raw, 'f1');
    addNote(raw, 'n1', 'f1', null);
    addBullet(raw, 'open', 'n1', 'Moving #situation', 'situation', 'open');
    addBullet(raw, 'done', 'n1', 'New job #situation', 'situation', 'done', NOW);
    addBullet(raw, 'both', 'n1', 'Visa #followup #situation', 'followup', 'open');
    addBullet(raw, 'followup', 'n1', 'Rome #followup', 'followup', 'done', NOW);
    addBullet(raw, 'plain', 'n1', 'Loves jazz');
    raw.prepare('INSERT INTO bullet_tag (bullet_id, tag) VALUES (?, ?)').run('open', 'situation');
    const bullets = () =>
      raw.prepare('SELECT id, position, text, kind, state, done_at FROM bullet').all();
    const before = bullets();

    await initDatabase(db);

    expect(bullets()).toEqual(
      before.map((row) =>
        row.id === 'open' || row.id === 'done'
          ? { ...row, kind: null, state: null, done_at: null }
          : row,
      ),
    );
    expect(raw.prepare('SELECT tag FROM bullet_tag').all()).toEqual([{ tag: 'situation' }]);
  });

  describe('Notes outlive Meetups (ADR-0001)', () => {
    it('keeps a Note as a Standalone note with its Spoke on date when its Meetup is deleted', async () => {
      const { raw } = await freshNotebook();
      addFriend(raw, 'f1');
      addMeetup(raw, 'm1', ['f1']);
      addNote(raw, 'n1', 'f1', 'm1', '2026-12-24');

      raw.prepare('DELETE FROM meetup WHERE id = ?').run('m1');

      expect(raw.prepare('SELECT meetup_id, spoke_on FROM note WHERE id = ?').get('n1')).toEqual({
        meetup_id: null,
        spoke_on: '2026-12-24',
      });
    });

    it('makes a Note standalone when its Friend is removed from the Meetup', async () => {
      const { raw } = await freshNotebook();
      addFriend(raw, 'f1', 'Martín');
      addFriend(raw, 'f2', 'Lucía');
      addMeetup(raw, 'm1', ['f1', 'f2']);
      addNote(raw, 'n1', 'f1', 'm1');
      addNote(raw, 'n2', 'f2', 'm1');

      raw
        .prepare('DELETE FROM meetup_friend WHERE meetup_id = ? AND friend_id = ?')
        .run('m1', 'f1');

      expect(raw.prepare('SELECT meetup_id FROM note WHERE id = ?').get('n1')).toEqual({
        meetup_id: null,
      });
      expect(raw.prepare('SELECT meetup_id FROM note WHERE id = ?').get('n2')).toEqual({
        meetup_id: 'm1',
      });
    });

    it('deletes scheduled notifications with their Meetup', async () => {
      const { raw } = await freshNotebook();
      addFriend(raw, 'f1');
      addMeetup(raw, 'm1', ['f1']);
      raw
        .prepare(
          'INSERT INTO scheduled_notification (meetup_id, kind, os_notification_id, fires_at) VALUES (?, ?, ?, ?)',
        )
        .run('m1', 'before', 'os-1', '2026-12-28T18:00:00.000Z');

      raw.prepare('DELETE FROM meetup WHERE id = ?').run('m1');

      expect(count(raw, 'scheduled_notification')).toBe(0);
    });
  });

  it('deletes everything about a Friend with the Friend, but keeps Meetups', async () => {
    const { raw } = await freshNotebook();
    addFriend(raw, 'f1', 'Martín');
    addFriend(raw, 'f2', 'Lucía');
    addMeetup(raw, 'm1', ['f1', 'f2']);
    addNote(raw, 'n1', 'f1', 'm1');
    addNote(raw, 'n2', 'f1', null, '2026-11-02');
    addBullet(raw, 'b1', 'n1', 'Ask about the new job #followup', 'followup', 'open');
    addBullet(raw, 'b2', 'n2', 'Moving flat #home');
    raw.prepare('INSERT INTO bullet_tag (bullet_id, tag) VALUES (?, ?)').run('b1', 'followup');
    raw.prepare('INSERT INTO bullet_tag (bullet_id, tag) VALUES (?, ?)').run('b2', 'home');
    raw
      .prepare(
        `INSERT INTO relation (id, friend_id, name, relation, note, position, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run('r1', 'f1', 'Sofía', 'daughter', 'born 2022', 0, NOW);

    raw.prepare('DELETE FROM friend WHERE id = ?').run('f1');

    expect(count(raw, 'note')).toBe(0);
    expect(count(raw, 'bullet')).toBe(0);
    expect(count(raw, 'bullet_tag')).toBe(0);
    expect(count(raw, 'relation')).toBe(0);
    expect(raw.prepare('SELECT friend_id FROM meetup_friend').all()).toEqual([{ friend_id: 'f2' }]);
    expect(count(raw, 'meetup')).toBe(1);
  });

  it('allows at most one Note per Friend per Meetup, and any number of Standalone notes', async () => {
    const { raw } = await freshNotebook();
    addFriend(raw, 'f1');
    addMeetup(raw, 'm1', ['f1']);
    addNote(raw, 'n1', 'f1', 'm1');

    expect(() => addNote(raw, 'n2', 'f1', 'm1')).toThrow(/UNIQUE/);
    addNote(raw, 'n3', 'f1', null);
    addNote(raw, 'n4', 'f1', null);
    expect(count(raw, 'note')).toBe(3);
  });

  describe('rejects malformed rows', () => {
    it('rejects a Note for a Friend that does not exist', async () => {
      const { raw } = await freshNotebook();
      expect(() => addNote(raw, 'n1', 'missing', null)).toThrow(/FOREIGN KEY/);
    });

    it.each(['2026-12-4', '24/12/2026', '2026-12-24T10:00:00Z'])(
      'rejects a Spoke on date of %s',
      async (spokeOn) => {
        const { raw } = await freshNotebook();
        addFriend(raw, 'f1');
        expect(() => addNote(raw, 'n1', 'f1', null, spokeOn)).toThrow(/CHECK/);
      },
    );

    it('rejects timestamps that are not ISO-8601 UTC', async () => {
      const { raw } = await freshNotebook();
      expect(() =>
        raw
          .prepare('INSERT INTO friend (id, name, created_at) VALUES (?, ?, ?)')
          .run('f1', 'Martín', '2026-12-23 15:00'),
      ).toThrow(/CHECK/);
    });

    it.each([
      ['an unknown kind', 'todo', 'open', null],
      ['a kind without a state', 'followup', null, null],
      ['a state without a kind', null, 'open', null],
      ['done without done_at', 'followup', 'done', null],
      ['done_at while open', 'followup', 'open', NOW],
      ['done_at on a plain Bullet', null, null, NOW],
    ])('rejects a Bullet with %s', async (_label, kind, state, doneAt) => {
      const { raw } = await freshNotebook();
      addFriend(raw, 'f1');
      addNote(raw, 'n1', 'f1', null);
      expect(() => addBullet(raw, 'b1', 'n1', 'text', kind, state, doneAt)).toThrow(/CHECK/);
    });

    it.each([
      ['a day the month does not have', 'birthday', null, 4, 31],
      ['30 February', 'birthday', null, 2, 30],
      ['month 13', 'birthday', null, 13, 1],
      ['no label', 'other', null, 3, 14],
      ['a label on a Birthday', 'birthday', 'Mum', 3, 14],
      ['an unknown kind', 'funeral', 'Mum', 3, 14],
    ])('rejects an Important date with %s', async (_, kind, label, month, day) => {
      const { raw } = await freshNotebook();
      addFriend(raw, 'f1');
      const add = raw.prepare(
        'INSERT INTO important_date (id, friend_id, kind, label, month, day, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      );
      add.run('fine', 'f1', 'birthday', null, 2, 29, NOW);
      expect(() => add.run('d1', 'f1', kind, label, month, day, NOW)).toThrow(/CHECK/);
    });

    it('accepts a done Follow-up and a plain Bullet', async () => {
      const { raw } = await freshNotebook();
      addFriend(raw, 'f1');
      addNote(raw, 'n1', 'f1', null);
      addBullet(raw, 'b1', 'n1', 'Ask about Rome #followup', 'followup', 'done', NOW);
      addBullet(raw, 'b2', 'n1', 'Loves jazz');
      expect(count(raw, 'bullet')).toBe(2);
    });

    it('rejects an unknown scheduled notification kind', async () => {
      const { raw } = await freshNotebook();
      addFriend(raw, 'f1');
      addMeetup(raw, 'm1', ['f1']);
      expect(() =>
        raw
          .prepare(
            'INSERT INTO scheduled_notification (meetup_id, kind, os_notification_id, fires_at) VALUES (?, ?, ?, ?)',
          )
          .run('m1', 'during', 'os-1', '2026-12-28T18:00:00.000Z'),
      ).toThrow(/CHECK/);
    });
  });
});
